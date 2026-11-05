# Proguard / R8 rules for LocalMind Mobile.
# React Native
-keep,allowobfuscation @interface com.facebook.proguard.annotations.DoNotStrip
-keep,allowobfuscation @interface com.facebook.proguard.annotations.KeepGettersAndSetters
-keep class com.facebook.react.bridge.** { *; }
-dontwarn com.facebook.react.**

# react-native-document-picker
-keep class com.reactlibrary.** { *; }

# react-native-fs
-keep class com.rnfs.** { *; }

# react-native-tts
-keep class net.osmand.**
-keep class com.harishpadmanabh.** { *; }

# react-native-voice
-dontwarn android.speech.**

# Notifee
-keep class io.invertase.notifee.** { *; }
-dontwarn io.invertase.**

# react-native-vector-icons (fonts are assets, nothing to obfuscate)

# react-native-pdf (PDF engine, JNI bridge classes must survive R8)
-keep class org.wonday.pdf.** { *; }
-dontwarn org.wonday.pdf.**

# react-native-blob-util (file system / download engine)
-keep class com.ReactNativeBlobUtil.** { *; }
-dontwarn com.ReactNativeBlobUtil.**

# @react-native-clipboard/clipboard
-keep class com.reactnativecommunity.clipboard.** { *; }
-dontwarn com.reactnativecommunity.clipboard.**

# react-native-screens (Crucial for NativeStack navigation & FragmentManager)
-keep class com.swmansion.rnscreens.** { *; }
-dontwarn com.swmansion.rnscreens.**

# react-native-reanimated (Crucial for spring animations & UI thread worklets)
-keep class com.swmansion.reanimated.** { *; }
-dontwarn com.swmansion.reanimated.**

# react-native-gesture-handler (Crucial for touch interactions & drawer)
-keep class com.swmansion.gesturehandler.** { *; }
-dontwarn com.swmansion.gesturehandler.**

# react-native-safe-area-context
-keep class com.th3rdwave.safeareacontext.** { *; }
-dontwarn com.th3rdwave.safeareacontext.**

# react-native-linear-gradient
-keep class com.BV.LinearGradient.** { *; }
-dontwarn com.BV.LinearGradient.**

# react-native-keychain & Android KeyStore crypto
-keep class com.oblador.keychain.** { *; }
-keep class com.facebook.crypto.** { *; }
-dontwarn com.oblador.keychain.**

# @react-native-community/netinfo
-keep class com.reactnativecommunity.netinfo.** { *; }
-dontwarn com.reactnativecommunity.netinfo.**

# @react-native-async-storage/async-storage
-keep class com.reactnativecommunity.asyncstorage.** { *; }
-dontwarn com.reactnativecommunity.asyncstorage.**

# react-native-webview
-keep class com.reactnativecommunity.webview.** { *; }
-dontwarn com.reactnativecommunity.webview.**

# Keep JNI-facing methods of RN native modules generally
-keepclasseswithmembernames class * { native <methods>; }

