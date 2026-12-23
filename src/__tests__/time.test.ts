import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adjustDurationField,
  calculateRemainingMs,
  clampField,
  durationToMs,
  formatTwoDigits,
  isDurationZero,
  MAX_DURATION_MS,
  MAX_HOURS,
  MAX_MINUTES,
  MAX_SECONDS,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  MS_PER_SECOND,
  msToDuration,
  PRESET_MINUTES,
  presetMinutesToDuration,
  sanitizeDuration,
} from '../utils/time.ts';

test('one-minute countdown second-to-minute transition', () => {
  const startMs = 1_700_000_000_000;
  const endMs = startMs + MS_PER_MINUTE;

  // At t=0ms elapsed -> 00 / 01 / 00
  assert.deepEqual(msToDuration(calculateRemainingMs(endMs, startMs)), {
    hours: 0,
    minutes: 1,
    seconds: 0,
  });

  // At t=1000ms elapsed -> 00 / 00 / 59
  assert.deepEqual(msToDuration(calculateRemainingMs(endMs, startMs + 1000)), {
    hours: 0,
    minutes: 0,
    seconds: 59,
  });

  // At t=59_500ms elapsed -> 00 / 00 / 01 (ceil keeps 1s visible until 0)
  assert.deepEqual(msToDuration(calculateRemainingMs(endMs, startMs + 59_500)), {
    hours: 0,
    minutes: 0,
    seconds: 1,
  });

  // At t=60_000ms elapsed -> 00 / 00 / 00
  assert.deepEqual(msToDuration(calculateRemainingMs(endMs, startMs + 60_000)), {
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  // Past end timestamp -> never negative
  assert.equal(calculateRemainingMs(endMs, startMs + 90_000), 0);
  assert.deepEqual(msToDuration(-5000), { hours: 0, minutes: 0, seconds: 0 });
});

test('minute-to-hour transitions for multi-hour countdowns', () => {
  const startMs = 1_700_000_000_000;
  const totalMs = durationToMs({ hours: 2, minutes: 0, seconds: 0 });
  const endMs = startMs + totalMs;

  assert.deepEqual(msToDuration(calculateRemainingMs(endMs, startMs)), {
    hours: 2,
    minutes: 0,
    seconds: 0,
  });

  // 1 second elapsed -> 01 / 59 / 59
  assert.deepEqual(msToDuration(calculateRemainingMs(endMs, startMs + MS_PER_SECOND)), {
    hours: 1,
    minutes: 59,
    seconds: 59,
  });

  // 1 hour + 1 second elapsed -> 00 / 59 / 59
  assert.deepEqual(
    msToDuration(calculateRemainingMs(endMs, startMs + MS_PER_HOUR + MS_PER_SECOND)),
    {
      hours: 0,
      minutes: 59,
      seconds: 59,
    },
  );
});

test('long-duration background accuracy has zero drift', () => {
  const startMs = 1_700_000_000_000;
  const configured = { hours: 12, minutes: 34, seconds: 56 };
  const endMs = startMs + durationToMs(configured);

  // Simulate device locked / app suspended for 11h 34m 50s
  const suspendedMs = 11 * MS_PER_HOUR + 34 * MS_PER_MINUTE + 50 * MS_PER_SECOND;
  const remaining = calculateRemainingMs(endMs, startMs + suspendedMs);

  assert.equal(remaining, 1 * MS_PER_HOUR + 6 * MS_PER_SECOND);
  assert.deepEqual(msToDuration(remaining), { hours: 1, minutes: 0, seconds: 6 });
});

test('pause and resume preserves exact remaining milliseconds', () => {
  const startMs = 1_700_000_000_000;
  const endMs = startMs + 25 * MS_PER_MINUTE;

  // Pause after 10 minutes 15.4 seconds
  const pauseAt = startMs + 10 * MS_PER_MINUTE + 15_400;
  const preservedMs = calculateRemainingMs(endMs, pauseAt);
  assert.equal(preservedMs, 14 * MS_PER_MINUTE + 44_600);

  // Resume 3 hours later
  const resumeAt = pauseAt + 3 * MS_PER_HOUR;
  const resumedEndMs = resumeAt + preservedMs;

  assert.equal(calculateRemainingMs(resumedEndMs, resumeAt), preservedMs);
  assert.deepEqual(msToDuration(calculateRemainingMs(resumedEndMs, resumeAt)), {
    hours: 0,
    minutes: 14,
    seconds: 45,
  });
});

test('zero-duration validation and field boundaries', () => {
  assert.equal(isDurationZero({ hours: 0, minutes: 0, seconds: 0 }), true);
  assert.equal(isDurationZero({ hours: 0, minutes: 0, seconds: 1 }), false);

  // Never negative
  assert.equal(clampField('hours', -5), 0);
  assert.equal(clampField('minutes', -1), 0);
  assert.equal(clampField('seconds', -99), 0);

  // Upper bounds
  assert.equal(clampField('hours', 150), MAX_HOURS);
  assert.equal(clampField('minutes', 60), MAX_MINUTES);
  assert.equal(clampField('seconds', 99), MAX_SECONDS);

  // Step adjustments respect bounds
  const zero = { hours: 0, minutes: 0, seconds: 0 };
  assert.deepEqual(adjustDurationField(zero, 'hours', -1), zero);
  assert.deepEqual(adjustDurationField(zero, 'minutes', -1), zero);
  assert.deepEqual(adjustDurationField(zero, 'seconds', -1), zero);

  const max = { hours: 99, minutes: 59, seconds: 59 };
  assert.deepEqual(adjustDurationField(max, 'hours', 1), max);
  assert.deepEqual(adjustDurationField(max, 'minutes', 1), max);
  assert.deepEqual(adjustDurationField(max, 'seconds', 1), max);
  assert.equal(durationToMs(max), MAX_DURATION_MS);

  // Sanitization handles NaN / invalid values
  assert.deepEqual(sanitizeDuration({ hours: Number.NaN, minutes: 120, seconds: -3 }), {
    hours: 0,
    minutes: 59,
    seconds: 0,
  });
});

test('quick-duration presets map accurately', () => {
  assert.deepEqual([...PRESET_MINUTES], [1, 5, 10, 15, 25, 30, 45, 60]);
  assert.deepEqual(presetMinutesToDuration(1), { hours: 0, minutes: 1, seconds: 0 });
  assert.deepEqual(presetMinutesToDuration(25), { hours: 0, minutes: 25, seconds: 0 });
  assert.deepEqual(presetMinutesToDuration(60), { hours: 1, minutes: 0, seconds: 0 });
});

test('two-digit formatting always outputs 00..99', () => {
  assert.equal(formatTwoDigits(0), '00');
  assert.equal(formatTwoDigits(5), '05');
  assert.equal(formatTwoDigits(9), '09');
  assert.equal(formatTwoDigits(10), '10');
  assert.equal(formatTwoDigits(59), '59');
  assert.equal(formatTwoDigits(99), '99');
  assert.equal(formatTwoDigits(-4), '00');
});
