package com.poran.storyai

import android.Manifest
import android.annotation.SuppressLint
import android.annotation.TargetApi
import android.app.Activity
import android.app.Dialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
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
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import java.util.UUID

/**
 * Pure zero-AndroidX host activity for PORAN STORY AI.
 * Eliminates androidx.startup.InitializationProvider, lifecycle, savedstate,
 * and R8 reflection startup crashes across Android 8.0 (API 26) to Android 15 (API 35).
 */
class MainActivity : Activity(), TextToSpeech.OnInitListener {
    companion object {
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val START_URL = "https://$APP_HOST/index.html"
        private const val REQ_FILE_CHOOSER = 1001
        private const val REQ_RECORD_AUDIO = 1002
    }

    private var webView: WebView? = null
    private var popupDialog: Dialog? = null
    private var popupWebView: WebView? = null
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingPermissionRequest: PermissionRequest? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var backCallback: Any? = null
    private val jsErrorLog = ArrayList<String>(12)

    @TargetApi(Build.VERSION_CODES.TIRAMISU)
    private object Api33BackHelper {
        fun register(activity: Activity, onBack: () -> Unit): Any {
            val cb = android.window.OnBackInvokedCallback { onBack() }
            activity.onBackInvokedDispatcher.registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                cb
            )
            return cb
        }

        fun unregister(activity: Activity, handle: Any?) {
            val cb = handle as? android.window.OnBackInvokedCallback ?: return
            activity.onBackInvokedDispatcher.unregisterOnBackInvokedCallback(cb)
        }
    }

    private fun recordJsError(msg: String) {
        synchronized(jsErrorLog) {
            if (jsErrorLog.size >= 12) jsErrorLog.removeAt(0)
            jsErrorLog.add(msg.take(400))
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

    private fun createResponse(
        mimeType: String,
        encoding: String?,
        statusCode: Int,
        reasonPhrase: String,
        bytes: ByteArray? = null,
        stream: java.io.InputStream? = null
    ): WebResourceResponse {
        val headers = mapOf(
            "Access-Control-Allow-Origin" to "*",
            "Cache-Control" to "no-cache"
        )
        val body = stream ?: ByteArrayInputStream(bytes ?: ByteArray(0))
        return WebResourceResponse(mimeType, encoding, statusCode, reasonPhrase, headers, body)
    }

    private fun openBundledAsset(rawPath: String): WebResourceResponse {
        val clean = rawPath.removePrefix("/").substringBefore('?').substringBefore('#')
        if (clean.contains("..")) {
            return createResponse("text/plain", "UTF-8", 403, "Forbidden", "Forbidden".toByteArray())
        }

        // Bundled offline APK has no local Express server; return proper 404 JSON instead of index.html
        if (clean.startsWith("api/")) {
            val payload = """{"error":"Offline Android APK mode — backend API unavailable."}"""
            return createResponse("application/json", "UTF-8", 404, "Not Found", payload.toByteArray())
        }

        val lastSegment = clean.substringAfterLast('/')
        val isSpaRoute = clean.isEmpty() || !lastSegment.contains('.')
        val assetPath = if (isSpaRoute) "www/index.html" else "www/$clean"

        return try {
            val stream = assets.open(assetPath)
            val (mimeType, encoding) = resolveMimeAndEncoding(assetPath)
            createResponse(mimeType, encoding, 200, "OK", stream = stream)
        } catch (_: Exception) {
            createResponse("text/plain", "UTF-8", 404, "Not Found", "Asset not found: $assetPath".toByteArray())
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

    private fun applySystemBarAppearance() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                window.insetsController?.setSystemBarsAppearance(
                    0,
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                        WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                )
            } else {
                @Suppress("DEPRECATION")
                window.decorView.systemUiVisibility = window.decorView.systemUiVisibility and
                    View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR.inv()
            }
        } catch (_: Throwable) {
        }
    }

    private fun handleBackAction(): Boolean {
        if (popupDialog?.isShowing == true) {
            if (popupWebView?.canGoBack() == true) {
                popupWebView?.goBack()
            } else {
                closePopupWindow()
            }
            return true
        }
        val wv = webView
        if (wv != null && wv.canGoBack()) {
            wv.goBack()
            return true
        }
        return false
    }

    private fun buildCrashRecoveryView(trace: String): View {
        val dp = resources.displayMetrics.density
        val pad = (20 * dp).toInt()
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#07070A"))
            setPadding(pad, (40 * dp).toInt(), pad, pad)
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )

            addView(
                TextView(this@MainActivity).apply {
                    text = "PORAN STORY AI"
                    textSize = 22f
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(Color.parseColor("#FF2D46"))
                    gravity = Gravity.CENTER
                }
            )
            addView(
                TextView(this@MainActivity).apply {
                    text = "আগেরবার অ্যাপ চালু হতে সমস্যা হয়েছিল। নিচের তথ্যটি কপি করুন অথবা আবার চালু করুন।"
                    textSize = 14f
                    setTextColor(Color.WHITE)
                    gravity = Gravity.CENTER
                    setPadding(0, (12 * dp).toInt(), 0, (16 * dp).toInt())
                }
            )
            addView(
                ScrollView(this@MainActivity).apply {
                    setBackgroundColor(Color.parseColor("#13141B"))
                    layoutParams = LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        0,
                        1f
                    )
                    addView(
                        TextView(this@MainActivity).apply {
                            text = trace
                            textSize = 11f
                            typeface = Typeface.MONOSPACE
                            setTextColor(Color.parseColor("#E2E8F0"))
                            setPadding((14 * dp).toInt(), (14 * dp).toInt(), (14 * dp).toInt(), (14 * dp).toInt())
                            setTextIsSelectable(true)
                        }
                    )
                }
            )
            addView(
                LinearLayout(this@MainActivity).apply {
                    orientation = LinearLayout.HORIZONTAL
                    setPadding(0, (16 * dp).toInt(), 0, 0)
                    addView(
                        Button(this@MainActivity).apply {
                            text = "কপি করুন / Copy"
                            setBackgroundColor(Color.parseColor("#252734"))
                            setTextColor(Color.WHITE)
                            layoutParams = LinearLayout.LayoutParams(0, (48 * dp).toInt(), 1f).apply {
                                marginEnd = (8 * dp).toInt()
                            }
                            setOnClickListener {
                                try {
                                    val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                    cm.setPrimaryClip(ClipData.newPlainText("PORAN Error", trace))
                                    Toast.makeText(this@MainActivity, "Error copied!", Toast.LENGTH_SHORT).show()
                                } catch (_: Throwable) {
                                }
                            }
                        }
                    )
                    addView(
                        Button(this@MainActivity).apply {
                            text = "অ্যাপ চালু করুন"
                            setBackgroundColor(Color.parseColor("#FF2D46"))
                            setTextColor(Color.WHITE)
                            layoutParams = LinearLayout.LayoutParams(0, (48 * dp).toInt(), 1f).apply {
                                marginStart = (8 * dp).toInt()
                            }
                            setOnClickListener {
                                PoranApp.clearSavedCrashTrace(this@MainActivity)
                                recreate()
                            }
                        }
                    )
                }
            )
        }
    }

    private fun buildWebViewUnavailableView(detail: String): View {
        val dp = resources.displayMetrics.density
        val pad = (24 * dp).toInt()
        val extra = synchronized(jsErrorLog) {
            if (jsErrorLog.isEmpty()) "" else "\n\n" + jsErrorLog.joinToString("\n")
        }
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#07070A"))
            setPadding(pad, pad, pad, pad)

            addView(
                TextView(this@MainActivity).apply {
                    text = "PORAN STORY AI"
                    textSize = 24f
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(Color.WHITE)
                    gravity = Gravity.CENTER
                }
            )
            addView(
                TextView(this@MainActivity).apply {
                    text = "অ্যাপটি চালু করতে Android System WebView আপডেট করুন।\n\n$detail$extra"
                    textSize = 13f
                    setTextColor(Color.parseColor("#CBD5E1"))
                    gravity = Gravity.CENTER
                    setPadding(0, (16 * dp).toInt(), 0, (24 * dp).toInt())
                    setTextIsSelectable(true)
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
            addView(
                Button(this@MainActivity).apply {
                    text = "আবার চেষ্টা করুন / Retry"
                    setBackgroundColor(Color.parseColor("#252734"))
                    setTextColor(Color.WHITE)
                    layoutParams = LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                    ).apply {
                        topMargin = (12 * dp).toInt()
                    }
                    setOnClickListener { recreate() }
                }
            )
        }
    }

    @Suppress("DEPRECATION")
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        PoranApp.recordStage(this, "main_onCreate_start")

        try {
            window.statusBarColor = Color.parseColor("#07070A")
            window.navigationBarColor = Color.parseColor("#0D0E13")
        } catch (_: Throwable) {
        }

        // If the previous launch crashed and Android blocked CrashActivity, show the saved trace here
        val savedCrash = PoranApp.readSavedCrashTrace(this)
        if (!savedCrash.isNullOrBlank()) {
            setContentView(buildCrashRecoveryView(savedCrash))
            applySystemBarAppearance()
            return
        }

        if (BuildConfig.DEBUG) {
            try {
                WebView.setWebContentsDebuggingEnabled(true)
            } catch (_: Throwable) {
            }
        }

        PoranApp.recordStage(this, "root_creating")
        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#07070A"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        // Safe status bar / notch / navigation bar / keyboard insets on Android 8-15 without AndroidX
        try {
            root.setOnApplyWindowInsetsListener { view, insets ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    val bars = insets.getInsets(
                        WindowInsets.Type.systemBars() or
                            WindowInsets.Type.displayCutout() or
                            WindowInsets.Type.ime()
                    )
                    view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
                    WindowInsets.CONSUMED
                } else {
                    view.setPadding(
                        insets.systemWindowInsetLeft,
                        insets.systemWindowInsetTop,
                        insets.systemWindowInsetRight,
                        insets.systemWindowInsetBottom
                    )
                    insets.consumeSystemWindowInsets()
                }
            }
        } catch (_: Throwable) {
        }

        try {
            PoranApp.recordStage(this, "webview_creating")
            val created = WebView(this).apply {
                setBackgroundColor(Color.parseColor("#07070A"))
                overScrollMode = View.OVER_SCROLL_NEVER
                layoutParams = FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )

                PoranApp.recordStage(this@MainActivity, "webview_settings")
                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    if (Build.VERSION.SDK_INT < 35) {
                        try {
                            databaseEnabled = true
                        } catch (_: Throwable) {
                        }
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

                PoranApp.recordStage(this@MainActivity, "webview_clients")
                webViewClient = object : WebViewClient() {
                    override fun shouldInterceptRequest(
                        view: WebView,
                        request: WebResourceRequest
                    ): WebResourceResponse? {
                        return try {
                            val uri = request.url
                            if (uri?.host == APP_HOST) {
                                openBundledAsset(uri.path ?: "/")
                            } else {
                                super.shouldInterceptRequest(view, request)
                            }
                        } catch (_: Throwable) {
                            null
                        }
                    }

                    override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                        super.onPageStarted(view, url, favicon)
                        PoranApp.recordStage(this@MainActivity, "page_started")
                    }

                    override fun onPageFinished(view: WebView?, url: String?) {
                        super.onPageFinished(view, url)
                        PoranApp.recordStage(this@MainActivity, "page_finished")
                    }

                    override fun onReceivedError(
                        view: WebView?,
                        request: WebResourceRequest?,
                        error: WebResourceError?
                    ) {
                        super.onReceivedError(view, request, error)
                        val isMain = request?.isForMainFrame == true
                        val desc = error?.description?.toString() ?: "Unknown load error"
                        recordJsError("WebError(${error?.errorCode}): $desc")
                        if (isMain && request?.url?.host == APP_HOST) {
                            runOnUiThread {
                                setContentView(buildWebViewUnavailableView("Page load error: $desc"))
                            }
                        }
                    }

                    override fun onReceivedHttpError(
                        view: WebView?,
                        request: WebResourceRequest?,
                        errorResponse: WebResourceResponse?
                    ) {
                        super.onReceivedHttpError(view, request, errorResponse)
                        val url = request?.url?.toString() ?: ""
                        if (request?.isForMainFrame == true && request.url?.host == APP_HOST) {
                            val status = errorResponse?.statusCode ?: 0
                            recordJsError("HTTP $status: $url")
                            if (status >= 400) {
                                runOnUiThread {
                                    setContentView(
                                        buildWebViewUnavailableView("Bundled asset missing (HTTP $status): $url")
                                    )
                                }
                            }
                        }
                    }

                    override fun shouldOverrideUrlLoading(
                        view: WebView,
                        request: WebResourceRequest
                    ): Boolean {
                        val url = request.url
                        val host = url.host ?: ""
                        if (host == APP_HOST ||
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
                    override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                        if (consoleMessage?.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                            recordJsError(
                                "JS: ${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                            )
                        }
                        return super.onConsoleMessage(consoleMessage)
                    }

                    override fun onPermissionRequest(request: PermissionRequest?) {
                        if (request == null) return
                        runOnUiThread {
                            val needsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                            if (needsAudio) {
                                val granted = checkSelfPermission(
                                    Manifest.permission.RECORD_AUDIO
                                ) == PackageManager.PERMISSION_GRANTED
                                if (granted) {
                                    try {
                                        request.grant(request.resources)
                                    } catch (_: Throwable) {
                                    }
                                } else {
                                    pendingPermissionRequest = request
                                    requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQ_RECORD_AUDIO)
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
                            startActivityForResult(intent, REQ_FILE_CHOOSER)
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
                                        if (u.host == APP_HOST) {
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
                                        setPadding(
                                            (14 * dp).toInt(),
                                            (10 * dp).toInt(),
                                            (10 * dp).toInt(),
                                            (10 * dp).toInt()
                                        )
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
            PoranApp.recordStage(this, "set_content_view")
            setContentView(root)
        } catch (err: Throwable) {
            PoranApp.recordStage(this, "webview_init_failed")
            setContentView(buildWebViewUnavailableView(err.message ?: "WebView initialization failed"))
            return
        }

        // Apply system bar icon appearance strictly after setContentView
        applySystemBarAppearance()
        try {
            root.requestApplyInsets()
        } catch (_: Throwable) {
        }

        // Predictive back support for Android 13-15 (isolated to avoid VerifyError on API 26-32)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            try {
                backCallback = Api33BackHelper.register(this) {
                    if (!handleBackAction()) {
                        finish()
                    }
                }
            } catch (_: Throwable) {
            }
        }

        PoranApp.recordStage(this, "load_url_start")
        webView?.loadUrl(START_URL)

        // Initialize native TTS engine after first frame so slow/disabled OEM TTS never blocks or crashes launch
        root.post { initTtsSafely() }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (!handleBackAction()) {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_FILE_CHOOSER) return

        val callback = fileUploadCallback
        fileUploadCallback = null
        if (callback == null) return

        if (resultCode != RESULT_OK || data == null) {
            callback.onReceiveValue(null)
            return
        }

        val clipData = data.clipData
        val uris = when {
            clipData != null && clipData.itemCount > 0 -> {
                Array(clipData.itemCount) { i -> clipData.getItemAt(i).uri }
            }
            data.data != null -> arrayOf(data.data!!)
            else -> null
        }
        callback.onReceiveValue(uris)
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != REQ_RECORD_AUDIO) return

        val req = pendingPermissionRequest
        pendingPermissionRequest = null
        if (req != null) {
            val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
            try {
                if (granted) {
                    req.grant(req.resources)
                } else {
                    req.deny()
                }
            } catch (_: Throwable) {
            }
        }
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
        fun getStartupStage(): String = PoranApp.getLastStage(this@MainActivity)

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
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            try {
                Api33BackHelper.unregister(this, backCallback)
            } catch (_: Throwable) {
            }
            backCallback = null
        }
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
