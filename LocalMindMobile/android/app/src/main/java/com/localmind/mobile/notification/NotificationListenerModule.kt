package com.localmind.mobile.notification

import android.app.NotificationManager
import android.content.Context
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

import android.content.ComponentName

/**
 * JS-facing module: exposes whether the user has granted notification-access,
 * and a trigger to open system settings. The actual capture happens in
 * [LocalMindNotificationListener] which emits events to JS.
 */
class NotificationListenerModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "LocalMindNotificationListener"

    @ReactMethod
    fun isNotificationAccessGranted(promise: Promise) {
        val granted = runCatching {
            val nm = reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            val component = ComponentName(reactApplicationContext, LocalMindNotificationListener::class.java)
            nm?.isNotificationListenerAccessGranted(component) ?: false
        }.getOrDefault(false)
        promise.resolve(granted)
    }

    @ReactMethod
    fun openNotificationAccessSettings() {
        runCatching {
            val intent = android.content.Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            reactApplicationContext.startActivity(intent)
        }
    }
}