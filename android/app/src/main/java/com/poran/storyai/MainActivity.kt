package com.poran.storyai

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.Dialog
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.provider.MediaStore
import android.speech.tts.TextToSpeech
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import java.util.UUID

class MainActivity : ComponentActivity(), TextToSpeech.OnInitListener {
    private var webView: WebView? = null
    private var popupDialog: Dialog? = null
    private var popupWebView: WebView? = null
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingPermissionRequest: PermissionRequest? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = fileUploadCallback
            fileUploadCallback = null
            if (callback == null) return@registerForActivityResult

            if (result.resultCode != Activity.RESULT_OK || result.data == null) {
                callback.onReceiveValue(null)
                return@registerForActivityResult
            }

            val data = result.data
            val clipData = data?.clipData
            val uris = when {
                clipData != null && clipData.itemCount > 0 -> {
                    Array(clipData.itemCount) { i -> clipData.getItemAt(i).uri }
                }
                data?.data != null -> arrayOf(data.data!!)
                else -> null
            }
            callback.onReceiveValue(uris)
        }

    private val audioPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            val req = pendingPermissionRequest
            pendingPermissionRequest = null
            if (req != null) {
                try {
                    if (granted) {
                        req.grant(req.resources)
                    } else {
                        req.deny()
                    }
                } catch (_: Throwable) {
                    // Request may already be closed by WebView
                }
            }
        }

    private fun initTtsSafely() {
        try {
            if (tts == null) {
                tts = TextToSpeech(applicationContext, this)
            }
        } catch (_: Throwable) {
            ttsReady = false
        }
    }

    private fun resolveMimeAndEncoding(path: String): Pair<String, String?> {
        val ext = path.substringAfterLast('.', "").lowercase(Locale.ROOT)
        return when (ext) {
            "html", "htm" -> "text/html" to "UTF-8"
            "js", "mjs" -> "text/javascript" to "UTF-8"
            "css" -> "text/css" to "UTF-8"
            "json" -> "application/json" to "UTF-8"
            "webmanifest" -> "application/manifest+json" to "UTF-8"
            "svg" -> "image/svg+xml" to "UTF-8"
            "xml" -> "application/xml" to "UTF-8"
            "txt" -> "text/plain" to "UTF-8"
            "png" -> "image/png" to null
            "jpg", "jpeg" -> "image/jpeg" to null
            "webp" -> "image/webp" to null
            "gif" -> "image/gif" to null
            "ico" -> "image/x-icon" to null
            "woff2" -> "font/woff2" to null
            "woff" -> "font/woff" to null
            "ttf" -> "font/ttf" to null
            "otf" -> "font/otf" to null
            "mp3" -> "audio/mpeg" to null
            "wav" -> "audio/wav" to null
            "ogg" -> "audio/ogg" to null
            "mp4" -> "video/mp4" to null
            "wasm" -> "application/wasm" to null
            else -> "application/octet-stream" to null
        }
    }

    private fun openBundledAsset(rawPath: String): WebResourceResponse? {
        val clean = rawPath.removePrefix("/").substringBefore('?').substringBefore('#')
        if (clean.contains("..")) return null
        val lastSegment = clean.substringAfterLast('/')
        val isSpaRoute = clean.isEmpty() || !lastSegment.contains('.')
        val assetPath = if (isSpaRoute) "www/index.html" else "www/$clean"

        return try {
            val stream = assets.open(assetPath)
            val (mimeType, encoding) = resolveMimeAndEncoding(assetPath)
            WebResourceResponse(
                mimeType,
                encoding,
                200,
                "OK",
                mapOf("Access-Control-Allow-Origin" to "*"),
                stream
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun closePopupWindow() {
        try {
            popupWebView?.destroy()
        } catch (_: Throwable) {
        }
        popupWebView = null
        try {
            popupDialog?.dismiss()
        } catch (_: Throwable) {
        }
        popupDialog = null
    }

    private fun buildWebViewUnavailableView(detail: String): View {
        val dp = resources.displayMetrics.density
        val pad = (24 * dp).toInt()
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#07070A"))
            setPadding(pad, pad, pad, pad)

            addView(
                TextView(this@MainActivity).apply {
                    text = "PORAN STORY AI"
                    textSize = 24f
                    setTextColor(Color.WHITE)
                    gravity = Gravity.CENTER
                }
            )
            addView(
                TextView(this@MainActivity).apply {
                    text = "অ্যাপটি চালু করতে Android System WebView আপডেট করুন।\n\n$detail"
                    textSize = 14f
                    setTextColor(Color.parseColor("#CBD5E1"))
                    gravity = Gravity.CENTER
                    setPadding(0, (16 * dp).toInt(), 0, (24 * dp).toInt())
                }
            )
            addView(
                Button(this@MainActivity).apply {
                    text = "WebView আপডেট করুন"
                    setBackgroundColor(Color.parseColor("#FF2D46"))
                    setTextColor(Color.WHITE)
                    setOnClickListener {
                        try {
                            startActivity(
                                Intent(
                                    Intent.ACTION_VIEW,
                                    Uri.parse("market://details?id=com.google.android.webview")
                                )
                            )
                        } catch (_: Throwable) {
                            try {
                                startActivity(
                                    Intent(
                                        Intent.ACTION_VIEW,
                                        Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.webview")
                                    )
                                )
                            } catch (_: Throwable) {
                            }
                        }
                    }
                }
            )
        }
    }

    @Suppress("DEPRECATION")
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Pure obsidian system bars matching studio theme
        try {
            window.statusBarColor = Color.parseColor("#07070A")
            window.navigationBarColor = Color.parseColor("#0D0E13")
        } catch (_: Throwable) {
        }

        if (BuildConfig.DEBUG) {
            try {
                WebView.setWebContentsDebuggingEnabled(true)
            } catch (_: Throwable) {
            }
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#07070A"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        // Android 15 (targetSdk 35) edge-to-edge safe insets for notch, status bar, nav bar, and IME keyboard
        try {
            ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
                val bars = insets.getInsets(
                    WindowInsetsCompat.Type.systemBars() or
                        WindowInsetsCompat.Type.displayCutout() or
                        WindowInsetsCompat.Type.ime()
                )
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
                WindowInsetsCompat.CONSUMED
            }
        } catch (_: Throwable) {
        }

        try {
            val created = WebView(this).apply {
                setBackgroundColor(Color.parseColor("#07070A"))
                overScrollMode = View.OVER_SCROLL_NEVER
                layoutParams = FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )

                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    try {
                        databaseEnabled = true
                    } catch (_: Throwable) {
                    }
                    mediaPlaybackRequiresUserGesture = false
                    allowFileAccess = false
                    allowContentAccess = true
                    loadWithOverviewMode = true
                    useWideViewPort = true
                    builtInZoomControls = false
                    displayZoomControls = false
                    cacheMode = WebSettings.LOAD_DEFAULT
                    mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                    setSupportMultipleWindows(true)
                    javaScriptCanOpenWindowsAutomatically = true
                    try {
                        val ua = userAgentString ?: ""
                        if (ua.contains("; wv")) {
                            userAgentString = ua.replace("; wv", "")
                        }
                    } catch (_: Throwable) {
                    }
                }

                try {
                    CookieManager.getInstance().setAcceptCookie(true)
                    CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
                } catch (_: Throwable) {
                }

                addJavascriptInterface(AndroidBridge(), "AndroidBridge")

                webViewClient = object : WebViewClient() {
                    override fun shouldInterceptRequest(
                        view: WebView,
                        request: WebResourceRequest
                    ): WebResourceResponse? {
                        return try {
                            val uri = request.url
                            if (uri?.host == "appassets.androidplatform.net") {
                                openBundledAsset(uri.path ?: "/")
                            } else {
                                super.shouldInterceptRequest(view, request)
                            }
                        } catch (_: Throwable) {
                            null
                        }
                    }

                    override fun shouldOverrideUrlLoading(
                        view: WebView,
                        request: WebResourceRequest
                    ): Boolean {
                        val url = request.url
                        val host = url.host ?: ""
                        if (host == "appassets.androidplatform.net" ||
                            host.endsWith("firebaseapp.com") ||
                            host.endsWith("googleapis.com") ||
                            host.endsWith("google.com") ||
                            host.endsWith("gstatic.com") ||
                            host.endsWith("googleusercontent.com")
                        ) {
                            return false
                        }
                        return try {
                            startActivity(Intent(Intent.ACTION_VIEW, url))
                            true
                        } catch (_: Throwable) {
                            false
                        }
                    }

                    override fun onRenderProcessGone(
                        view: WebView?,
                        detail: RenderProcessGoneDetail?
                    ): Boolean {
                        // Gracefully recover instead of letting the OS kill the whole app
                        runOnUiThread {
                            try {
                                view?.let {
                                    (it.parent as? ViewGroup)?.removeView(it)
                                    it.destroy()
                                }
                                webView = null
                                recreate()
                            } catch (_: Throwable) {
                            }
                        }
                        return true
                    }
                }

                webChromeClient = object : WebChromeClient() {
                    override fun onPermissionRequest(request: PermissionRequest?) {
                        if (request == null) return
                        runOnUiThread {
                            val needsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                            if (needsAudio) {
                                val granted = ContextCompat.checkSelfPermission(
                                    this@MainActivity,
                                    Manifest.permission.RECORD_AUDIO
                                ) == PackageManager.PERMISSION_GRANTED
                                if (granted) {
                                    try {
                                        request.grant(request.resources)
                                    } catch (_: Throwable) {
                                    }
                                } else {
                                    pendingPermissionRequest = request
                                    audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                }
                            } else {
                                try {
                                    request.deny()
                                } catch (_: Throwable) {
                                }
                            }
                        }
                    }

                    override fun onShowFileChooser(
                        webView: WebView?,
                        filePathCallback: ValueCallback<Array<Uri>>?,
                        fileChooserParams: FileChooserParams?
                    ): Boolean {
                        fileUploadCallback?.onReceiveValue(null)
                        fileUploadCallback = filePathCallback
                        return try {
                            val intent = fileChooserParams?.createIntent()
                                ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                    addCategory(Intent.CATEGORY_OPENABLE)
                                    type = "*/*"
                                }
                            fileChooserLauncher.launch(intent)
                            true
                        } catch (_: Throwable) {
                            fileUploadCallback = null
                            false
                        }
                    }

                    override fun onCreateWindow(
                        view: WebView?,
                        isDialog: Boolean,
                        isUserGesture: Boolean,
                        resultMsg: Message?
                    ): Boolean {
                        val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                        return try {
                            closePopupWindow()
                            val child = WebView(this@MainActivity).apply {
                                setBackgroundColor(Color.WHITE)
                                settings.javaScriptEnabled = true
                                settings.domStorageEnabled = true
                                settings.javaScriptCanOpenWindowsAutomatically = true
                                settings.setSupportMultipleWindows(false)
                                try {
                                    val ua = settings.userAgentString ?: ""
                                    if (ua.contains("; wv")) {
                                        settings.userAgentString = ua.replace("; wv", "")
                                    }
                                } catch (_: Throwable) {
                                }
                                try {
                                    CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
                                } catch (_: Throwable) {
                                }
                                webViewClient = object : WebViewClient() {
                                    override fun shouldOverrideUrlLoading(
                                        v: WebView,
                                        req: WebResourceRequest
                                    ): Boolean {
                                        val u = req.url
                                        if (u.host == "appassets.androidplatform.net") {
                                            closePopupWindow()
                                            return true
                                        }
                                        return false
                                    }
                                }
                                webChromeClient = object : WebChromeClient() {
                                    override fun onCloseWindow(window: WebView?) {
                                        closePopupWindow()
                                    }
                                }
                            }

                            val dp = resources.displayMetrics.density
                            val container = LinearLayout(this@MainActivity).apply {
                                orientation = LinearLayout.VERTICAL
                                setBackgroundColor(Color.parseColor("#0D0E13"))
                                addView(
                                    LinearLayout(this@MainActivity).apply {
                                        orientation = LinearLayout.HORIZONTAL
                                        gravity = Gravity.CENTER_VERTICAL
                                        setBackgroundColor(Color.parseColor("#0D0E13"))
                                        setPadding((14 * dp).toInt(), (10 * dp).toInt(), (10 * dp).toInt(), (10 * dp).toInt())
                                        addView(
                                            TextView(this@MainActivity).apply {
                                                text = "Google / Firebase Sign In"
                                                textSize = 14f
                                                setTextColor(Color.WHITE)
                                                layoutParams = LinearLayout.LayoutParams(
                                                    0,
                                                    ViewGroup.LayoutParams.WRAP_CONTENT,
                                                    1f
                                                )
                                            }
                                        )
                                        addView(
                                            Button(this@MainActivity).apply {
                                                text = "✕"
                                                setBackgroundColor(Color.TRANSPARENT)
                                                setTextColor(Color.WHITE)
                                                setOnClickListener { closePopupWindow() }
                                            }
                                        )
                                    }
                                )
                                addView(
                                    child,
                                    LinearLayout.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT,
                                        0,
                                        1f
                                    )
                                )
                            }

                            val dialog = Dialog(
                                this@MainActivity,
                                android.R.style.Theme_DeviceDefault_NoActionBar
                            ).apply {
                                setContentView(container)
                                setOnCancelListener { closePopupWindow() }
                            }

                            popupWebView = child
                            popupDialog = dialog
                            dialog.show()

                            transport.webView = child
                            resultMsg.sendToTarget()
                            true
                        } catch (_: Throwable) {
                            closePopupWindow()
                            false
                        }
                    }

                    override fun onCloseWindow(window: WebView?) {
                        closePopupWindow()
                    }
                }
            }

            webView = created
            root.addView(created)
            setContentView(root)
        } catch (err: Throwable) {
            setContentView(buildWebViewUnavailableView(err.message ?: "WebView initialization failed"))
            return
        }

        // Apply light/dark system bar icons strictly AFTER setContentView
        try {
            WindowInsetsControllerCompat(window, window.decorView).apply {
                isAppearanceLightStatusBars = false
                isAppearanceLightNavigationBars = false
            }
            ViewCompat.requestApplyInsets(root)
        } catch (_: Throwable) {
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (popupDialog?.isShowing == true) {
                    if (popupWebView?.canGoBack() == true) {
                        popupWebView?.goBack()
                    } else {
                        closePopupWindow()
                    }
                    return
                }
                val wv = webView
                if (wv != null && wv.canGoBack()) {
                    wv.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        // Load the exact bundled PORAN STORY AI web studio over HTTPS asset origin
        webView?.loadUrl("https://appassets.androidplatform.net/index.html")

        // Initialize native TTS engine after first frame so slow/disabled OEM TTS never blocks or crashes launch
        root.post { initTtsSafely() }
    }

    override fun onResume() {
        super.onResume()
        try {
            webView?.onResume()
        } catch (_: Throwable) {
        }
    }

    override fun onPause() {
        try {
            webView?.onPause()
        } catch (_: Throwable) {
        }
        super.onPause()
    }

    override fun onInit(status: Int) {
        ttsReady = status == TextToSpeech.SUCCESS
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun isAndroidApp(): Boolean = true

        @JavascriptInterface
        fun speak(text: String, bcp47Lang: String) {
            runOnUiThread {
                if (tts == null) initTtsSafely()
                if (!ttsReady) {
                    Toast.makeText(this@MainActivity, "Voice engine starting...", Toast.LENGTH_SHORT).show()
                    return@runOnUiThread
                }
                try {
                    val requested = bcp47Lang.ifBlank { "bn-BD" }
                    val candidates = if (requested.startsWith("bn", ignoreCase = true)) {
                        listOf(requested, "bn-BD", "bn-IN", "bn")
                    } else {
                        listOf(requested)
                    }
                    var res = TextToSpeech.LANG_NOT_SUPPORTED
                    for (tag in candidates.distinct()) {
                        res = tts?.setLanguage(Locale.forLanguageTag(tag)) ?: TextToSpeech.LANG_NOT_SUPPORTED
                        if (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED) {
                            break
                        }
                    }
                    if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                        Toast.makeText(
                            this@MainActivity,
                            "Voice pack ($requested) not installed on device.",
                            Toast.LENGTH_SHORT
                        ).show()
                        return@runOnUiThread
                    }
                    tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, UUID.randomUUID().toString())
                } catch (_: Throwable) {
                    Toast.makeText(this@MainActivity, "Unable to play voice on this device.", Toast.LENGTH_SHORT).show()
                }
            }
        }

        @JavascriptInterface
        fun stopSpeak() {
            runOnUiThread {
                try {
                    tts?.stop()
                } catch (_: Throwable) {
                }
            }
        }

        @JavascriptInterface
        fun saveBase64File(base64Data: String, mimeType: String, fileName: String) {
            try {
                val safeName = fileName.replace(Regex("[\\\\/:*?\"<>|]"), "_").ifBlank { "poran_export.txt" }
                val bytes = Base64.decode(base64Data, Base64.DEFAULT)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                        put(MediaStore.Downloads.MIME_TYPE, mimeType.ifBlank { "application/octet-stream" })
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                        put(MediaStore.Downloads.IS_PENDING, 1)
                    }
                    val resolver = contentResolver
                    val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    if (uri != null) {
                        resolver.openOutputStream(uri)?.use { it.write(bytes) }
                        values.clear()
                        values.put(MediaStore.Downloads.IS_PENDING, 0)
                        resolver.update(uri, values, null, null)
                    }
                } else {
                    @Suppress("DEPRECATION")
                    val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    if (!dir.exists()) dir.mkdirs()
                    FileOutputStream(File(dir, safeName)).use { it.write(bytes) }
                }

                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Saved to Downloads: $safeName", Toast.LENGTH_LONG).show()
                }
            } catch (e: Exception) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Export failed: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }

        @JavascriptInterface
        fun shareText(title: String, body: String) {
            runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, title)
                        putExtra(Intent.EXTRA_TEXT, "$title\n\n$body")
                    }
                    startActivity(Intent.createChooser(intent, "Share Story"))
                } catch (_: Throwable) {
                    Toast.makeText(this@MainActivity, "No share app available.", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    override fun onDestroy() {
        closePopupWindow()
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Throwable) {
        }
        tts = null
        try {
            webView?.destroy()
        } catch (_: Throwable) {
        }
        webView = null
        super.onDestroy()
    }
}
