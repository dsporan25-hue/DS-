# Keep all app classes, entry points, and crash recovery handlers intact in release APKs
-keep class com.poran.storyai.** { *; }
-keepattributes *Annotation*, Signature, SourceFile, LineNumberTable

# Keep JavascriptInterface bridge for WebView exports, diagnostics & native TTS
-keepattributes JavascriptInterface
-keepclassmembers class com.poran.storyai.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
    <methods>;
}
