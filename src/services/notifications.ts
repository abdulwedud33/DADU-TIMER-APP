import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const ANDROID_CHANNEL_ID = 'timer-completion-v1';
let scheduledNotificationId: string | null = null;
let channelConfigured = false;
let handlerConfigured = false;

/**
 * Configures notification foreground behavior so that while the app is open
 * and active, completion is handled cleanly in-app without duplicate OS banners.
 * When the app is backgrounded or the phone is locked, the OS displays the
 * scheduled notification with sound and vibration natively.
 */
export function configureNotifications(): void {
  if (Platform.OS === 'web' || handlerConfigured) return;
  handlerConfigured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android' || channelConfigured) return;
  try {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Timer Completion',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 300, 250, 300],
      sound: 'default',
      enableVibrate: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    channelConfigured = true;
  } catch {
    // Ignore if unavailable
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    await ensureAndroidChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.status === 'granted') return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.status === 'granted';
  } catch {
    return false;
  }
}

/**
 * Schedules a native local notification for the exact end timestamp so that
 * if the OS suspends the app in the background or the screen is locked,
 * the user is still reliably alerted when the countdown finishes.
 */
export async function scheduleCompletionNotification(
  endTimestampMs: number,
  soundEnabled: boolean,
): Promise<void> {
  if (Platform.OS === 'web') return;

  await cancelCompletionNotification();

  const delayMs = endTimestampMs - Date.now();
  if (delayMs < 1500) {
    // Too close to schedule reliably; foreground timer will handle completion
    return;
  }

  try {
    const granted = await ensureNotificationPermission();
    if (!granted) return;

    const triggerDate = new Date(endTimestampMs);
    scheduledNotificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: "TIME'S UP!",
        body: 'Your countdown has finished.',
        sound: soundEnabled ? 'default' : undefined,
        priority: Notifications.AndroidNotificationPriority.HIGH,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        // Ring on time even when Android is saving battery
        delivery: 'alarmClock',
        channelId: Platform.OS === 'android' ? ANDROID_CHANNEL_ID : undefined,
      },
    });
  } catch {
    // Non-fatal if OS rejects scheduling
    scheduledNotificationId = null;
  }
}

export async function cancelCompletionNotification(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (scheduledNotificationId) {
      await Notifications.cancelScheduledNotificationAsync(scheduledNotificationId);
      scheduledNotificationId = null;
    } else {
      await Notifications.cancelAllScheduledNotificationsAsync();
    }
  } catch {
    scheduledNotificationId = null;
  }
}
