import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_DURATION,
  DEFAULT_SETTINGS,
  type PersistedTimerState,
  type SoundId,
  type TimerSettings,
  type TimerStatus,
} from '../types/timer';
import { sanitizeDuration } from '../utils/time';

const SETTINGS_KEY = '@dadu_timer/settings_v1';
const TIMER_STATE_KEY = '@dadu_timer/state_v1';

const VALID_SOUNDS: readonly SoundId[] = ['chime', 'pulse', 'zen'];
const VALID_STATUSES: readonly TimerStatus[] = ['idle', 'running', 'paused', 'completed'];

export async function loadSettings(): Promise<TimerSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<TimerSettings>;
    return {
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_SETTINGS.soundEnabled,
      vibrationEnabled:
        typeof parsed.vibrationEnabled === 'boolean'
          ? parsed.vibrationEnabled
          : DEFAULT_SETTINGS.vibrationEnabled,
      keepScreenAwake:
        typeof parsed.keepScreenAwake === 'boolean'
          ? parsed.keepScreenAwake
          : DEFAULT_SETTINGS.keepScreenAwake,
      soundId:
        parsed.soundId && VALID_SOUNDS.includes(parsed.soundId)
          ? parsed.soundId
          : DEFAULT_SETTINGS.soundId,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: TimerSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Non-fatal: app continues working in-memory if storage is temporarily unavailable
  }
}

export async function loadTimerState(): Promise<PersistedTimerState> {
  const fallback: PersistedTimerState = {
    configuredDuration: DEFAULT_DURATION,
    status: 'idle',
    endTimestampMs: null,
    remainingMsOnPause: 0,
    sessionId: null,
  };

  try {
    const raw = await AsyncStorage.getItem(TIMER_STATE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;

    const configuredDuration = sanitizeDuration(parsed.configuredDuration ?? DEFAULT_DURATION);
    const status =
      parsed.status && VALID_STATUSES.includes(parsed.status) ? parsed.status : 'idle';
    const endTimestampMs =
      typeof parsed.endTimestampMs === 'number' && Number.isFinite(parsed.endTimestampMs)
        ? parsed.endTimestampMs
        : null;
    const remainingMsOnPause =
      typeof parsed.remainingMsOnPause === 'number' && Number.isFinite(parsed.remainingMsOnPause)
        ? Math.max(0, parsed.remainingMsOnPause)
        : 0;
    const sessionId = typeof parsed.sessionId === 'string' ? parsed.sessionId : null;

    return {
      configuredDuration,
      status,
      endTimestampMs,
      remainingMsOnPause,
      sessionId,
    };
  } catch {
    return fallback;
  }
}

export async function saveTimerState(state: PersistedTimerState): Promise<void> {
  try {
    await AsyncStorage.setItem(TIMER_STATE_KEY, JSON.stringify(state));
  } catch {
    // Non-fatal
  }
}
