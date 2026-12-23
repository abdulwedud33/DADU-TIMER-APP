import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_DURATION,
  DEFAULT_SETTINGS,
  type HistoryEntry,
  type PersistedTimerState,
  type Preset,
  type SessionSpec,
  type TimerSettings,
  type TimerStatus,
} from '../types/timer';
import {
  sanitizeHistory,
  sanitizePresets,
  sanitizeRecents,
  STARTER_PRESETS,
} from '../utils/library';
import { sanitizeDurationMs, sanitizeRun, sanitizeSoundId } from '../utils/session';
import { sanitizeDuration } from '../utils/time';

const SETTINGS_KEY = '@dadu_timer/settings_v1';
const TIMER_STATE_KEY = '@dadu_timer/state_v1';

const PRESETS_KEY = '@dadu_timer/presets_v1';
const HISTORY_KEY = '@dadu_timer/history_v1';
const RECENTS_KEY = '@dadu_timer/recents_v1';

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
      soundId: sanitizeSoundId(parsed.soundId) ?? DEFAULT_SETTINGS.soundId,
      digitSize:
        parsed.digitSize === 'small' || parsed.digitSize === 'medium'
          ? parsed.digitSize
          : DEFAULT_SETTINGS.digitSize,
      digitSpacing:
        parsed.digitSpacing === 'compact' || parsed.digitSpacing === 'wide'
          ? parsed.digitSpacing
          : DEFAULT_SETTINGS.digitSpacing,
      autoHideControls:
        typeof parsed.autoHideControls === 'boolean'
          ? parsed.autoHideControls
          : DEFAULT_SETTINGS.autoHideControls,
      defaultDurationMs: sanitizeDurationMs(parsed.defaultDurationMs),
      introSeen: parsed.introSeen === true,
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
    run: null,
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
      run: sanitizeRun(parsed.run),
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

async function loadList<T>(key: string, parse: (value: unknown) => T[], fallback: T[]): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw === null ? fallback : parse(JSON.parse(raw));
  } catch {
    return fallback;
  }
}

async function saveList(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Non-fatal: the change stays in memory until the app closes
  }
}

export const loadPresets = () => loadList(PRESETS_KEY, sanitizePresets, [...STARTER_PRESETS]);
export const loadHistory = () => loadList(HISTORY_KEY, sanitizeHistory, []);
export const loadRecents = () => loadList(RECENTS_KEY, sanitizeRecents, []);

export const savePresets = (value: readonly Preset[]) => saveList(PRESETS_KEY, value);
export const saveHistory = (value: readonly HistoryEntry[]) => saveList(HISTORY_KEY, value);
export const saveRecents = (value: readonly SessionSpec[]) => saveList(RECENTS_KEY, value);
