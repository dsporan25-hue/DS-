# Keep Room entities & DAOs
-keep class com.poran.storyai.data.** { *; }
-keepattributes *Annotation*, Signature

# Keep JavascriptInterface bridge for WebView exports & native TTS
-keepattributes JavascriptInterface
-keep class com.poran.storyai.MainActivity { *; }
-keepclassmembers class com.poran.storyai.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
    <methods>;
}

# Keep AndroidX WebKit / WebViewAssetLoader for bundled assets in release APKs
-keep class androidx.webkit.** { *; }

# OkHttp
-dontwarn okhttp3.**
-dontwarn okio.**
