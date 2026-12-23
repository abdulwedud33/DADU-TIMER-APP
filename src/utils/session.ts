import type { ActiveRun, RepeatConfig, SessionSpec, SoundId, TimerSettings } from '../types/timer';
import { MAX_DURATION_MS, MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from './time.ts';

export const MIN_REPEATS = 2;
/** Keeps every interval alert within the 64 pending notifications iOS allows. */
export const MAX_REPEATS = 20;
export const MAX_NAME_LENGTH = 32;

const SOUND_IDS: readonly SoundId[] = ['chime', 'pulse', 'zen', 'bell', 'marimba', 'dawn'];

export interface Phase {
  kind: 'work' | 'break';
  /** 1-based repetition this phase belongs to. */
  round: number;
  durationMs: number;
}

export function makeSpec(
  spec: Partial<SessionSpec> & Pick<SessionSpec, 'durationMs'>,
): SessionSpec {
  return {
    kind: 'timer',
    name: null,
    sound: null,
    vibration: null,
    presetId: null,
    repeat: null,
    pairMs: null,
    ...spec,
  };
}

export function buildPhases(spec: SessionSpec): Phase[] {
  const count = spec.repeat?.count ?? 1;
  const breakMs = spec.repeat?.breakMs ?? 0;
  const phases: Phase[] = [];
  for (let round = 1; round <= count; round += 1) {
    phases.push({ kind: 'work', round, durationMs: spec.durationMs });
    if (breakMs > 0 && round < count) {
      phases.push({ kind: 'break', round, durationMs: breakMs });
    }
  }
  return phases;
}

export interface ReconcileResult {
  phaseIndex: number;
  endTimestampMs: number;
  /** When the whole session finished, or null if it is still going. */
  completedAtMs: number | null;
  /** End time of the most recent phase that finished, or null if none did. */
  lastPhaseEndMs: number | null;
}

/**
 * Works out where a session is at `nowMs`, from absolute timestamps only, so a
 * repeat timer stays exact even if the app slept through several intervals.
 */
export function reconcile(
  phases: readonly Phase[],
  phaseIndex: number,
  endTimestampMs: number,
  nowMs: number,
): ReconcileResult {
  let index = phaseIndex;
  let end = endTimestampMs;
  let lastPhaseEndMs: number | null = null;
  while (end <= nowMs) {
    lastPhaseEndMs = end;
    const next = phases[index + 1];
    if (!next) {
      return { phaseIndex: index, endTimestampMs: end, completedAtMs: end, lastPhaseEndMs };
    }
    index += 1;
    end += next.durationMs;
  }
  return { phaseIndex: index, endTimestampMs: end, completedAtMs: null, lastPhaseEndMs };
}

export interface ClockReading {
  /** Date.now(): what the end time is measured in. The user can change it. */
  wallMs: number;
  /** performance.now(): can't be changed, but may stop while the phone sleeps. */
  steadyMs: number;
}

const CLOCK_SHIFT_TOLERANCE_MS = 2000;

/**
 * How far the phone's clock was moved between two readings, or 0. Only valid if
 * the app was open the whole time: after sleep the two clocks differ naturally.
 */
export function detectClockShift(before: ClockReading, now: ClockReading): number {
  const shift = now.wallMs - before.wallMs - (now.steadyMs - before.steadyMs);
  return Math.abs(shift) > CLOCK_SHIFT_TOLERANCE_MS ? shift : 0;
}

/** A phase can never have more time left than its full length, even if the clock was set back. */
export function clampEnd(endTimestampMs: number, phase: Phase | undefined, nowMs: number): number {
  return phase ? Math.min(endTimestampMs, nowMs + phase.durationMs) : endTimestampMs;
}

/** Delay until the displayed second changes, so the countdown wakes once per second. */
export function msUntilNextSecond(remainingMs: number): number {
  return (remainingMs % MS_PER_SECOND || MS_PER_SECOND) + 5;
}

export const FINAL_COUNTDOWN_SECONDS = 10;
/** Later than this into a second, a tick would sound out of step with the numbers. */
const TICK_WINDOW_MS = 300;

/** The second that should tick now, from 10 down to 1, or null. */
export function finalCountdownSecond(remainingMs: number): number | null {
  const second = Math.ceil(remainingMs / MS_PER_SECOND);
  if (second < 1 || second > FINAL_COUNTDOWN_SECONDS) return null;
  return second * MS_PER_SECOND - remainingMs < TICK_WINDOW_MS ? second : null;
}

/** Time counted down so far, excluding breaks. */
export function countedMs(
  phases: readonly Phase[],
  phaseIndex: number,
  remainingMs: number,
): number {
  return phases.reduce((total, phase, index) => {
    if (phase.kind === 'break' || index > phaseIndex) return total;
    if (index < phaseIndex) return total + phase.durationMs;
    return total + Math.max(0, phase.durationMs - remainingMs);
  }, 0);
}

export function totalWorkMs(spec: SessionSpec): number {
  return spec.durationMs * (spec.repeat?.count ?? 1);
}

export function totalSessionMs(spec: SessionSpec): number {
  return buildPhases(spec).reduce((total, phase) => total + phase.durationMs, 0);
}

export interface PhaseAlert {
  atMs: number;
  title: string;
  body: string;
}

/** One alert per remaining phase, so each interval rings with the app closed. */
export function buildAlerts(
  spec: SessionSpec,
  phaseIndex: number,
  endTimestampMs: number,
): PhaseAlert[] {
  const phases = buildPhases(spec);
  const label = sessionLabel(spec);
  const count = spec.repeat?.count ?? 1;
  const alerts: PhaseAlert[] = [];
  let atMs = endTimestampMs;
  for (let index = phaseIndex; index < phases.length; index += 1) {
    const phase = phases[index];
    const next = phases[index + 1];
    if (!next) {
      alerts.push({ atMs, title: "TIME'S UP!", body: `${label} finished.` });
      break;
    }
    alerts.push(
      phase.kind === 'break'
        ? { atMs, title: 'Break over', body: `${label}: ${next.round} of ${count} started.` }
        : {
            atMs,
            title: `${phase.round} of ${count} done`,
            body:
              next.kind === 'break'
                ? `Break: ${formatDurationLabel(next.durationMs)}.`
                : `${label}: ${next.round} of ${count} started.`,
          },
    );
    atMs += next.durationMs;
  }
  return alerts;
}

export function resolveAlertSettings(
  spec: SessionSpec | null,
  settings: Pick<TimerSettings, 'soundEnabled' | 'soundId' | 'vibrationEnabled'>,
): { soundId: SoundId | null; vibrate: boolean } {
  const choice = spec?.sound ?? null;
  const soundId =
    choice === 'none' ? null : (choice ?? (settings.soundEnabled ? settings.soundId : null));
  return { soundId, vibrate: spec?.vibration ?? settings.vibrationEnabled };
}

/** "50 min", "1 h 30 min", "45 sec" */
export function formatDurationLabel(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / MS_PER_SECOND));
  const hours = Math.floor(totalSeconds / (MS_PER_HOUR / MS_PER_SECOND));
  const minutes = Math.floor((totalSeconds % 3600) / (MS_PER_MINUTE / MS_PER_SECOND));
  const seconds = totalSeconds % 60;
  const parts: string[] = [];
  if (hours) parts.push(`${hours} h`);
  if (minutes) parts.push(`${minutes} min`);
  if (seconds || parts.length === 0) parts.push(`${seconds} sec`);
  return parts.join(' ');
}

export function sessionLabel(spec: SessionSpec): string {
  if (spec.name) return spec.name;
  if (spec.kind === 'focus') return 'Focus';
  if (spec.kind === 'break') return 'Break';
  return formatDurationLabel(spec.durationMs);
}

/** "25 min", "4 × 25 min" */
export function sessionDetail(spec: SessionSpec): string {
  const duration = formatDurationLabel(spec.durationMs);
  return spec.repeat ? `${spec.repeat.count} × ${duration}` : duration;
}

// ── Validation of data read back from storage ──────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizeDurationMs(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < MS_PER_SECOND) return null;
  return Math.min(MAX_DURATION_MS, Math.trunc(value));
}

export function sanitizeSoundId(value: unknown): SoundId | null {
  return SOUND_IDS.find((id) => id === value) ?? null;
}

export function sanitizeName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return value.trim().slice(0, MAX_NAME_LENGTH) || null;
}

function sanitizeRepeat(value: unknown): RepeatConfig | null {
  if (!isRecord(value) || typeof value.count !== 'number' || !Number.isFinite(value.count)) {
    return null;
  }
  const count = Math.min(MAX_REPEATS, Math.trunc(value.count));
  if (count < MIN_REPEATS) return null;
  return { count, breakMs: sanitizeDurationMs(value.breakMs) ?? 0 };
}

export function sanitizeSpec(value: unknown): SessionSpec | null {
  if (!isRecord(value)) return null;
  const durationMs = sanitizeDurationMs(value.durationMs);
  if (durationMs === null) return null;
  return {
    kind: value.kind === 'focus' || value.kind === 'break' ? value.kind : 'timer',
    name: sanitizeName(value.name),
    durationMs,
    sound: value.sound === 'none' ? 'none' : sanitizeSoundId(value.sound),
    vibration: typeof value.vibration === 'boolean' ? value.vibration : null,
    presetId: typeof value.presetId === 'string' ? value.presetId : null,
    repeat: sanitizeRepeat(value.repeat),
    pairMs: sanitizeDurationMs(value.pairMs),
  };
}

export function sanitizeRun(value: unknown): ActiveRun | null {
  if (!isRecord(value)) return null;
  const spec = sanitizeSpec(value.spec);
  if (!spec) return null;
  const lastIndex = buildPhases(spec).length - 1;
  const index = typeof value.phaseIndex === 'number' ? Math.trunc(value.phaseIndex) : 0;
  return { spec, phaseIndex: Math.max(0, Math.min(lastIndex, index || 0)) };
}
