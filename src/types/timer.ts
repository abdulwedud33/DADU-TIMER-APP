export type DurationField = 'hours' | 'minutes' | 'seconds';

export interface TimerDuration {
  hours: number;
  minutes: number;
  seconds: number;
}

export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';

export type SoundId = 'chime' | 'pulse' | 'zen';

export interface SoundOption {
  id: SoundId;
  label: string;
  description: string;
}

export const SOUND_OPTIONS: readonly SoundOption[] = [
  { id: 'chime', label: 'Chime', description: 'Soft harmonic bell triad' },
  { id: 'pulse', label: 'Pulse', description: 'Gentle two-tone pulse' },
  { id: 'zen', label: 'Zen', description: 'Warm singing bowl' },
] as const;

export interface TimerSettings {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  keepScreenAwake: boolean;
  soundId: SoundId;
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
};

export interface PersistedTimerState {
  configuredDuration: TimerDuration;
  status: TimerStatus;
  /** Absolute epoch timestamp (ms) when a running timer finishes. */
  endTimestampMs: number | null;
  /** Exact remaining milliseconds preserved when paused. */
  remainingMsOnPause: number;
  /** Unique identifier for the current timer run to prevent duplicate completion alerts. */
  sessionId: string | null;
}
