export type DurationField = 'hours' | 'minutes' | 'seconds';

export interface TimerDuration {
  hours: number;
  minutes: number;
  seconds: number;
}

export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';

export type SoundId = 'chime' | 'pulse' | 'zen' | 'bell' | 'marimba' | 'dawn';

export interface SoundOption {
  id: SoundId;
  label: string;
  description: string;
}

export const SOUND_OPTIONS: readonly SoundOption[] = [
  { id: 'chime', label: 'Chime', description: 'Soft harmonic bell triad' },
  { id: 'pulse', label: 'Pulse', description: 'Gentle two-tone pulse' },
  { id: 'zen', label: 'Zen', description: 'Warm singing bowl' },
  { id: 'bell', label: 'Bell', description: 'Single clear bell' },
  { id: 'marimba', label: 'Marimba', description: 'Three soft wooden notes' },
  { id: 'dawn', label: 'Dawn', description: 'Slow, gentle swell' },
] as const;

export type DigitSize = 'small' | 'medium' | 'large';
export type DigitSpacing = 'compact' | 'normal' | 'wide';

export interface TimerSettings {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  keepScreenAwake: boolean;
  soundId: SoundId;
  digitSize: DigitSize;
  digitSpacing: DigitSpacing;
  autoHideControls: boolean;
  /** Duration shown when the app opens. null = whatever was set last. */
  defaultDurationMs: number | null;
  /** True once the first-use tips were dismissed. */
  introSeen: boolean;
}

export const DEFAULT_DURATION: TimerDuration = {
  hours: 0,
  minutes: 25,
  seconds: 0,
};

export const DEFAULT_SETTINGS: TimerSettings = {
  soundEnabled: true,
  vibrationEnabled: true,
  keepScreenAwake: true,
  soundId: 'chime',
  digitSize: 'large',
  digitSpacing: 'normal',
  autoHideControls: true,
  defaultDurationMs: null,
  introSeen: false,
};

/** A completion sound chosen for one timer. null = use the app setting. */
export type SoundChoice = SoundId | 'none' | null;

export type SessionKind = 'timer' | 'focus' | 'break';

export interface RepeatConfig {
  /** How many times the countdown runs in total. */
  count: number;
  /** Break between repetitions. 0 = none. */
  breakMs: number;
}

/** Everything needed to start (or restart) a countdown. */
export interface SessionSpec {
  kind: SessionKind;
  name: string | null;
  durationMs: number;
  sound: SoundChoice;
  /** null = use the app setting. */
  vibration: boolean | null;
  presetId: string | null;
  repeat: RepeatConfig | null;
  /** For a focus session: the break to offer. For its break: the focus length to return to. */
  pairMs: number | null;
}

export interface ActiveRun {
  spec: SessionSpec;
  /** Position in the list returned by buildPhases(spec). */
  phaseIndex: number;
}

export type PresetIcon =
  | 'clock'
  | 'target'
  | 'zap'
  | 'coffee'
  | 'moon'
  | 'book-open'
  | 'activity'
  | 'wind'
  | 'thermometer'
  | 'edit-3'
  | 'music'
  | 'sun';

export interface Preset {
  id: string;
  name: string;
  durationMs: number;
  sound: SoundChoice;
  vibration: boolean | null;
  icon: PresetIcon | null;
}

export interface HistoryEntry {
  id: string;
  spec: SessionSpec;
  /** Time actually counted down, excluding breaks and pauses. */
  actualMs: number;
  finishedAtMs: number;
  status: 'completed' | 'stopped';
}

export interface PersistedTimerState {
  configuredDuration: TimerDuration;
  status: TimerStatus;
  /** Absolute epoch timestamp (ms) when a running timer finishes. */
  endTimestampMs: number | null;
  /** Exact remaining milliseconds preserved when paused. */
  remainingMsOnPause: number;
  /** Unique identifier for the current timer run to prevent duplicate completion alerts. */
  sessionId: string | null;
  /** What is counting down. Absent in data saved by version 1.0. */
  run: ActiveRun | null;
}
