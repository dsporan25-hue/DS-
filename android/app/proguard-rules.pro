# Keep app entry points & crash handler intact in release APKs
-keep class com.poran.storyai.PoranApp { *; }
-keep class com.poran.storyai.MainActivity { *; }
-keep class com.poran.storyai.CrashActivity { *; }
-keepattributes *Annotation*, Signature, SourceFile, LineNumberTable

# Keep JavascriptInterface bridge for WebView exports & native TTS
-keepattributes JavascriptInterface
-keepclassmembers class com.poran.storyai.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
    <methods>;
}

# Keep AndroidX WebKit classes
-keep class androidx.webkit.** { *; }
