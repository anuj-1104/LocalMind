/**
 * Local notification service (notifee).
 * Mirrors the Android POST_NOTIFICATIONS permission + a local notification channel.
 * The Android notification *listener* (device notification sync) is an Android-only
 * capability and is provided as a native module (see android/.../NotificationListenerModule.kt).
 */
import { Platform, ToastAndroid } from 'react-native';
import notifee, { AndroidImportance, AuthorizationStatus } from '@notifee/react-native';

const CHANNEL_ID = 'localmind-alerts';
const DEBOUNCE_WINDOW_MS = 6000; // Suppress identical notifications within 6 seconds
const recentNotifications = new Map<string, number>();

/**
 * Clean up old entries from the debounce cache periodically.
 */
function cleanupDebounceCache(now: number): void {
  for (const [key, timestamp] of recentNotifications.entries()) {
    if (now - timestamp > DEBOUNCE_WINDOW_MS * 2) {
      recentNotifications.delete(key);
    }
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    const settings = await notifee.requestPermission();
    return (
      settings.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
      settings.authorizationStatus === AuthorizationStatus.PROVISIONAL
    );
  } catch {
    return false;
  }
}

export async function setupChannel(): Promise<void> {
  try {
    await notifee.createChannel({
      id: CHANNEL_ID,
      name: 'LocalMind Alerts',
      importance: AndroidImportance.DEFAULT,
      vibration: false,
    });
  } catch { }
}

/**
 * Displays a non-intrusive on-screen Android Toast instead of a system status bar notification.
 * Ideal for short user actions like "Copied to clipboard" or small status updates.
 */
export function showToast(message: string): void {
  if (Platform.OS === 'android') {
    ToastAndroid.show(message, ToastAndroid.SHORT);
  }
}

/**
 * Display a local notification with built-in deduplication and debouncing to prevent spam.
 */
export async function showLocalNotification(
  title: string,
  body: string,
  type: 'INFO' | 'ALERT' | 'SUCCESS' | 'ERROR' = 'INFO',
  customId?: string,
): Promise<void> {
  const now = Date.now();
  cleanupDebounceCache(now);

  const dedupeKey = `${title.trim().toLowerCase()}:${body.trim().toLowerCase()}`;
  const lastFired = recentNotifications.get(dedupeKey);

  // Suppress duplicate notification if it fired recently
  if (lastFired && now - lastFired < DEBOUNCE_WINDOW_MS) {
    return;
  }
  recentNotifications.set(dedupeKey, now);

  // Generate a stable notification ID so consecutive alerts of the same category
  // update the existing notification rather than stacking infinitely in the notification drawer
  const notificationId =
    customId || `lm_${title.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

  try {
    await setupChannel();
    await notifee.displayNotification({
      id: notificationId,
      title,
      body,
      android: {
        channelId: CHANNEL_ID,
        pressAction: { id: 'default' },
        smallIcon: 'ic_notification',
        color: type === 'ERROR' ? '#B3261E' : '#6750A4',
      },
    });
  } catch (e) {
    console.warn('Notification display failed', e);
  }
}

/** Convenience wrapper used across the app */
export async function notify(
  title: string,
  body: string,
  type?: 'INFO' | 'ALERT' | 'SUCCESS' | 'ERROR',
): Promise<void> {
  await showLocalNotification(title, body, type);
}

