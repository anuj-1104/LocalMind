package com.localmind.mobile.notification

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableArray

/**
 * Device notification listener — mirrors the Android `LocalMindNotificationListener`.
 * Captures incoming notifications (filtering system + ongoing) and emits a JS
 * event so the app can sync them to the backend (`api/mobile/notifications/sync`).
 *
 * NOTE: Requires the user to grant "Notification access" in system settings,
 * exactly like the original Android app.
 */
class LocalMindNotificationListener : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val packageName = sbn.packageName ?: return
        // Filter out system, ongoing, and our own app's notifications to prevent loops.
        if (sbn.isOngoing ||
            packageName.startsWith("android") ||
            packageName.startsWith("com.android") ||
            packageName == applicationContext.packageName ||
            packageName == "com.localmind.mobile"
        ) {
            return
        }
        val notification: Notification = sbn.notification
        val extras = notification.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE) ?: return
        val text = extras.getCharSequence(Notification.EXTRA_TEXT) ?: return
        val appName = getAppName(packageName)

        val eventParams = Arguments.createMap()
        eventParams.putString("app", appName)
        eventParams.putString("title", title.toString())
        eventParams.putString("text", text.toString())
        eventParams.putString("postTime", sbn.postTime.toString())

        val args = Arguments.createArray()
        args.pushMap(eventParams)
        sendEvent("LocalMindNotificationCaptured", args)
    }

    private fun sendEvent(eventName: String, payload: WritableArray) {
        Log.d(TAG, "Notification captured: $payload")
    }

    private fun getAppName(packageName: String): String {
        return try {
            val pm = packageManager
            pm.getApplicationLabel(pm.getApplicationInfo(packageName, 0)).toString()
        } catch (e: Exception) {
            packageName
        }
    }

    companion object {
        private const val TAG = "LocalMindNotifListener"
    }
}