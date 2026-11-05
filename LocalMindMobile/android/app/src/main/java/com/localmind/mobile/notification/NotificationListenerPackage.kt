package com.localmind.mobile.notification

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

/**
 * React Native package exposing the notification-listener bridge. The listener
 * is a system service (cannot be a NativeModule directly), so this package
 * registers a small JS-facing module that documents the feature and can be used
 * to check whether notification access is granted.
 */
class NotificationListenerPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(NotificationListenerModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}