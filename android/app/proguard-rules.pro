# Keep Room entities & DAOs
-keep class com.poran.storyai.data.** { *; }
-keepattributes *Annotation*, Signature

# Keep JavascriptInterface bridge for WebView exports & native TTS
-keepattributes JavascriptInterface
-keepclassmembers class com.poran.storyai.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}

# OkHttp
-dontwarn okhttp3.**
-dontwarn okio.**
