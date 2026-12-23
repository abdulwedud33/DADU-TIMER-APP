import type { DurationField, TimerDuration } from '../types/timer';

export const MAX_HOURS = 99;
export const MAX_MINUTES = 59;
export const MAX_SECONDS = 59;

export const MS_PER_SECOND = 1_000;
export const MS_PER_MINUTE = 60 * MS_PER_SECOND;
export const MS_PER_HOUR = 60 * MS_PER_MINUTE;

export const MAX_DURATION_MS =
  MAX_HOURS * MS_PER_HOUR + MAX_MINUTES * MS_PER_MINUTE + MAX_SECONDS * MS_PER_SECOND;

export const PRESET_MINUTES = [1, 5, 10, 15, 25, 30, 45, 60] as const;

export function clampField(field: DurationField, value: number): number {
  const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
  const max = field === 'hours' ? MAX_HOURS : field === 'minutes' ? MAX_MINUTES : MAX_SECONDS;
  return Math.max(0, Math.min(max, safe));
}

export function sanitizeDuration(duration: Partial<TimerDuration> | null | undefined): TimerDuration {
  return {
    hours: clampField('hours', duration?.hours ?? 0),
    minutes: clampField('minutes', duration?.minutes ?? 0),
    seconds: clampField('seconds', duration?.seconds ?? 0),
  };
}

export function adjustDurationField(
  duration: TimerDuration,
  field: DurationField,
  delta: number,
): TimerDuration {
  return {
    ...duration,
    [field]: clampField(field, duration[field] + delta),
  };
}

export function durationToMs(duration: TimerDuration): number {
  const clean = sanitizeDuration(duration);
  return (
    clean.hours * MS_PER_HOUR +
    clean.minutes * MS_PER_MINUTE +
    clean.seconds * MS_PER_SECOND
  );
}

/**
 * Converts remaining milliseconds to displayable hours, minutes, and seconds.
 * Uses ceiling to whole seconds so a 25:00 timer displays 00 / 25 / 00 at start
 * and transitions to 00 / 24 / 59 after elapsed time, never displaying negative values,
 * and reaching 00 / 00 / 00 cleanly at 0ms.
 */
export function msToDuration(remainingMs: number): TimerDuration {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
    return { hours: 0, minutes: 0, seconds: 0 };
  }

  const clampedMs = Math.min(remainingMs, MAX_DURATION_MS);
  const totalSeconds = Math.ceil(clampedMs / MS_PER_SECOND);

  const hours = Math.min(MAX_HOURS, Math.floor(totalSeconds / 3600));
  const afterHours = totalSeconds - hours * 3600;
  const minutes = Math.min(MAX_MINUTES, Math.floor(afterHours / 60));
  const seconds = Math.min(MAX_SECONDS, afterHours - minutes * 60);

  return { hours, minutes, seconds };
}

/**
 * Computes exact remaining time from an absolute target end timestamp.
 * Guarantees zero drift over long durations and accurate background recovery.
 */
export function calculateRemainingMs(endTimestampMs: number, nowMs: number = Date.now()): number {
  if (!Number.isFinite(endTimestampMs) || !Number.isFinite(nowMs)) {
    return 0;
  }
  return Math.max(0, endTimestampMs - nowMs);
}

export function formatTwoDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(99, Math.trunc(value))) : 0;
  return safe < 10 ? `0${safe}` : String(safe);
}

export function presetMinutesToDuration(minutes: number): TimerDuration {
  const safeMinutes = Math.max(0, Math.trunc(minutes));
  const hours = Math.min(MAX_HOURS, Math.floor(safeMinutes / 60));
  const remMinutes = safeMinutes % 60;
  return { hours, minutes: remMinutes, seconds: 0 };
}

export function isDurationZero(duration: TimerDuration): boolean {
  return durationToMs(duration) === 0;
}

export function durationsEqual(a: TimerDuration, b: TimerDuration): boolean {
  return a.hours === b.hours && a.minutes === b.minutes && a.seconds === b.seconds;
}
