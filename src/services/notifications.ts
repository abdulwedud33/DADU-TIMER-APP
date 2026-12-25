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
import { FINISH_VIBRATION_ROUNDS, vibrationPattern } from './haptics';

/** Alerts closer than this can't be scheduled reliably; the open app handles them. */
const MIN_LEAD_MS = 1500;

export interface AlertStyle {
  soundId: SoundId | null;
  vibrate: boolean;
}

/** The end of the whole timer rings for longer than the end of one repeat interval. */
function alertSound(soundId: SoundId, isFinish: boolean): string {
  return isFinish ? `${soundId}_long.mp3` : `${soundId}.mp3`;
}

function alertVibration(isFinish: boolean): number[] {
  return vibrationPattern(isFinish ? FINISH_VIBRATION_ROUNDS : 1);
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
async function ensureAndroidChannel(
  { soundId, vibrate }: AlertStyle,
  isFinish: boolean,
): Promise<string> {
  const id = `timer-v3-${isFinish ? 'finish' : 'interval'}-${soundId ?? 'silent'}-${vibrate ? 'vibrate' : 'still'}`;
  const sound = soundId ? soundId[0].toUpperCase() + soundId.slice(1) : 'Silent';
  await setNotificationChannelAsync(id, {
    name: `${isFinish ? 'Timer finished' : 'Interval finished'}: ${sound}${vibrate ? ', vibrate' : ''}`,
    importance: AndroidImportance.HIGH,
    vibrationPattern: vibrate ? alertVibration(isFinish) : null,
    enableVibrate: vibrate,
    sound: soundId ? alertSound(soundId, isFinish) : null,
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
    const isAndroid = Platform.OS === 'android';
    const finishChannel = isAndroid ? await ensureAndroidChannel(style, true) : undefined;
    const intervalChannel =
      isAndroid && alerts.length > 1 ? await ensureAndroidChannel(style, false) : undefined;
    if (!(await ensurePermission())) return;

    for (const [index, alert] of alerts.entries()) {
      const isFinish = index === alerts.length - 1;
      if (!isCurrent()) return;
      if (alert.atMs - Date.now() < MIN_LEAD_MS) continue;
      await scheduleNotificationAsync({
        content: {
          title: alert.title,
          body: alert.body,
          sound: style.soundId ? alertSound(style.soundId, isFinish) : undefined,
          priority: AndroidNotificationPriority.HIGH,
          vibrate: style.vibrate ? alertVibration(isFinish) : undefined,
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: new Date(alert.atMs),
          // Ring on time even when Android is saving battery
          delivery: 'alarmClock',
          channelId: isFinish ? finishChannel : intervalChannel,
        },
      });
    }
  });
}

/** Resolves once pending changes are done, including any permission question. */
export function whenAlertsSettled(): Promise<void> {
  return queue;
}

/** Clears finished alerts from the notification tray once the user is back in the app. */
export function dismissDeliveredAlerts(): void {
  if (Platform.OS === 'web') return;
  void dismissAllNotificationsAsync().catch(() => {});
}

export function cancelAlerts(): void {
  enqueue(() => cancelAllScheduledNotificationsAsync());
}
