import {
  AndroidImportance,
  AndroidNotificationPriority,
  AndroidNotificationVisibility,
  cancelAllScheduledNotificationsAsync,
  dismissAllNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';
import type { SoundId } from '../types/timer';
import type { PhaseAlert } from '../utils/session';

const VIBRATION_PATTERN = [0, 300, 250, 300];
/** Alerts closer than this can't be scheduled reliably; the open app handles them. */
const MIN_LEAD_MS = 1500;

export interface AlertStyle {
  soundId: SoundId | null;
  vibrate: boolean;
}

let handlerConfigured = false;
/** Bumped by every schedule/cancel, so only the latest request takes effect. */
let requestId = 0;
let queue: Promise<void> = Promise.resolve();

/**
 * While the app is open, completion is handled in-app, so the system alert stays
 * hidden. In the background or on a locked phone, the system shows it instead.
 */
export function configureNotifications(): void {
  if (Platform.OS === 'web' || handlerConfigured) return;
  handlerConfigured = true;

  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Android fixes a channel's sound and vibration when it is created, so each
 * combination needs a channel of its own. They are only created when first used.
 */
async function ensureAndroidChannel({ soundId, vibrate }: AlertStyle): Promise<string> {
  const id = `timer-v2-${soundId ?? 'silent'}-${vibrate ? 'vibrate' : 'still'}`;
  const sound = soundId ? soundId[0].toUpperCase() + soundId.slice(1) : 'Silent';
  await setNotificationChannelAsync(id, {
    name: `Timer finished: ${sound}${vibrate ? ', vibrate' : ''}`,
    importance: AndroidImportance.HIGH,
    vibrationPattern: vibrate ? VIBRATION_PATTERN : null,
    enableVibrate: vibrate,
    sound: soundId ? `${soundId}.wav` : null,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
  return id;
}

/** True or false once the user has decided; null if they haven't been asked yet. */
export async function getNotificationsAllowed(): Promise<boolean | null> {
  if (Platform.OS === 'web') return null;
  try {
    const { status } = await getPermissionsAsync();
    return status === 'undetermined' ? null : status === 'granted';
  } catch {
    return null;
  }
}

async function ensurePermission(): Promise<boolean> {
  const current = await getPermissionsAsync();
  if (current.status === 'granted') return true;
  return (await requestPermissionsAsync()).status === 'granted';
}

/** Runs requests one at a time so a late schedule can never outlive a newer cancel. */
function enqueue(task: (isCurrent: () => boolean) => Promise<void>): void {
  if (Platform.OS === 'web') return;
  requestId += 1;
  const id = requestId;
  queue = queue
    .then(() => (id === requestId ? task(() => id === requestId) : undefined))
    .catch(() => {
      // Non-fatal: the countdown still completes in-app
    });
}

/** Replaces all pending alerts, so the timer rings even if the app is closed. */
export function scheduleAlerts(alerts: readonly PhaseAlert[], style: AlertStyle): void {
  enqueue(async (isCurrent) => {
    await cancelAllScheduledNotificationsAsync();
    // The channel must exist before Android 13+ will show the permission prompt
    const channelId = Platform.OS === 'android' ? await ensureAndroidChannel(style) : undefined;
    if (!(await ensurePermission())) return;

    for (const alert of alerts) {
      if (!isCurrent()) return;
      if (alert.atMs - Date.now() < MIN_LEAD_MS) continue;
      await scheduleNotificationAsync({
        content: {
          title: alert.title,
          body: alert.body,
          sound: style.soundId ? `${style.soundId}.wav` : undefined,
          priority: AndroidNotificationPriority.HIGH,
          vibrate: style.vibrate ? VIBRATION_PATTERN : undefined,
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: new Date(alert.atMs),
          // Ring on time even when Android is saving battery
          delivery: 'alarmClock',
          channelId,
        },
      });
    }
  });
}

/** Clears finished alerts from the notification tray once the user is back in the app. */
export function dismissDeliveredAlerts(): void {
  if (Platform.OS === 'web') return;
  void dismissAllNotificationsAsync().catch(() => {});
}

export function cancelAlerts(): void {
  enqueue(() => cancelAllScheduledNotificationsAsync());
}
