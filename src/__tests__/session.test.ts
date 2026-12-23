import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addHistoryEntry,
  addRecent,
  countCompletedToday,
  duplicatePreset,
  MAX_HISTORY,
  MAX_RECENTS,
  presetToSpec,
  sanitizeHistory,
  sanitizePresets,
  STARTER_PRESETS,
  syncRecents,
  upsertPreset,
} from '../utils/library.ts';
import {
  buildAlerts,
  buildPhases,
  clampEnd,
  countedMs,
  detectClockShift,
  finalCountdownSecond,
  formatDurationLabel,
  makeSpec,
  MAX_REPEATS,
  msUntilNextSecond,
  reconcile,
  resolveAlertSettings,
  sanitizeRun,
  sanitizeSpec,
  totalSessionMs,
  totalWorkMs,
} from '../utils/session.ts';

const MIN = 60_000;
const T0 = 1_700_000_000_000;
const plain = makeSpec({ durationMs: 25 * MIN });
const repeat = makeSpec({ durationMs: 25 * MIN, repeat: { count: 3, breakMs: 5 * MIN } });
const settings = { soundEnabled: true, soundId: 'chime', vibrationEnabled: true } as const;

test('a plain timer is a single phase', () => {
  assert.deepEqual(buildPhases(plain), [{ kind: 'work', round: 1, durationMs: 25 * MIN }]);
});

test('repeats put breaks between rounds but not after the last', () => {
  assert.deepEqual(
    buildPhases(repeat).map((p) => `${p.kind}${p.round}`),
    ['work1', 'break1', 'work2', 'break2', 'work3'],
  );
  assert.equal(totalWorkMs(repeat), 75 * MIN);
  assert.equal(totalSessionMs(repeat), 85 * MIN);
  const noBreak = makeSpec({ durationMs: MIN, repeat: { count: 3, breakMs: 0 } });
  assert.deepEqual(buildPhases(noBreak).map((p) => p.kind), ['work', 'work', 'work']);
});

test('reconcile stays exact across intervals missed in the background', () => {
  const phases = buildPhases(repeat);
  const firstEnd = T0 + 25 * MIN;
  assert.equal(reconcile(phases, 0, firstEnd, T0).lastPhaseEndMs, null);
  // 57 min in: 25 work + 5 break + 25 work done, 2 min into the second break
  assert.deepEqual(reconcile(phases, 0, firstEnd, T0 + 57 * MIN), {
    phaseIndex: 3,
    endTimestampMs: T0 + 60 * MIN,
    completedAtMs: null,
    lastPhaseEndMs: T0 + 55 * MIN,
  });
  // Reopened hours later: finished at the true time, not at reopening
  assert.equal(reconcile(phases, 0, firstEnd, T0 + 500 * MIN).completedAtMs, T0 + 85 * MIN);
});

test('a plain timer completes exactly at its end', () => {
  const phases = buildPhases(plain);
  assert.equal(reconcile(phases, 0, T0, T0 - 1).completedAtMs, null);
  assert.equal(reconcile(phases, 0, T0, T0).completedAtMs, T0);
});

test('counted time ignores breaks', () => {
  const phases = buildPhases(repeat);
  assert.equal(countedMs(phases, 0, 20 * MIN), 5 * MIN);
  assert.equal(countedMs(phases, 1, 1 * MIN), 25 * MIN);
  assert.equal(countedMs(phases, 2, 24 * MIN), 26 * MIN);
});

test('one alert is scheduled per remaining phase, within the iOS limit', () => {
  const alerts = buildAlerts(repeat, 0, T0);
  assert.deepEqual(
    alerts.map((a) => (a.atMs - T0) / MIN),
    [0, 5, 30, 35, 60],
  );
  assert.equal(alerts[0].title, '1 of 3 done');
  assert.equal(alerts[1].title, 'Break over');
  assert.equal(alerts[4].title, "TIME'S UP!");
  assert.equal(buildAlerts(repeat, 4, T0).length, 1);
  const longest = makeSpec({ durationMs: MIN, repeat: { count: MAX_REPEATS, breakMs: MIN } });
  assert.ok(buildAlerts(longest, 0, T0).length <= 64);
});

test('per-timer alerts override the app settings', () => {
  assert.deepEqual(resolveAlertSettings(plain, settings), { soundId: 'chime', vibrate: true });
  const quiet = makeSpec({ durationMs: MIN, sound: 'none', vibration: false });
  assert.deepEqual(resolveAlertSettings(quiet, settings), { soundId: null, vibrate: false });
  const loud = makeSpec({ durationMs: MIN, sound: 'zen', vibration: true });
  const off = { soundEnabled: false, soundId: 'chime', vibrationEnabled: false } as const;
  assert.deepEqual(resolveAlertSettings(loud, off), { soundId: 'zen', vibrate: true });
  assert.deepEqual(resolveAlertSettings(plain, off), { soundId: null, vibrate: false });
});

test('duration labels', () => {
  assert.equal(formatDurationLabel(50 * MIN), '50 min');
  assert.equal(formatDurationLabel(90 * MIN), '1 h 30 min');
  assert.equal(formatDurationLabel(45_000), '45 sec');
  assert.equal(formatDurationLabel(0), '0 sec');
});

test('corrupt saved data is dropped or clamped, never trusted', () => {
  assert.equal(sanitizeSpec(null), null);
  assert.equal(sanitizeSpec({ durationMs: 'x' }), null);
  assert.equal(sanitizeSpec({ durationMs: 0 }), null);
  assert.equal(sanitizeSpec({ durationMs: MIN, repeat: { count: 9999 } })?.repeat?.count, MAX_REPEATS);
  assert.equal(sanitizeSpec({ durationMs: MIN, repeat: { count: 1 } })?.repeat, null);
  assert.equal(sanitizeSpec({ durationMs: MIN, sound: 'gone' })?.sound, null);
  assert.equal(sanitizeRun({ spec: repeat, phaseIndex: 99 })?.phaseIndex, 4);
  assert.deepEqual(sanitizePresets('nope'), []);
  assert.equal(sanitizePresets([null, { id: 'a' }, STARTER_PRESETS[0]]).length, 1);
  assert.deepEqual(sanitizeHistory([{ id: 'x', spec: {} }]), []);
});

test('presets: add, edit, duplicate, and survive a save/load round trip', () => {
  const added = upsertPreset(STARTER_PRESETS, { ...STARTER_PRESETS[0], id: 'mine', name: 'Mine' });
  assert.equal(added.length, 9);
  const edited = upsertPreset(added, { ...added[8], durationMs: MIN });
  assert.equal(edited.length, 9);
  assert.equal(edited[8].durationMs, MIN);
  const copied = duplicatePreset(edited, 'starter-pomodoro', 'copy');
  assert.equal(copied[2].name, 'Pomodoro copy');
  assert.deepEqual(sanitizePresets(JSON.parse(JSON.stringify(copied))), copied);
});

test('history is newest first, de-duplicated and capped', () => {
  const entry = (id: string, at: number) =>
    ({ id, spec: plain, actualMs: 1, finishedAtMs: at, status: 'completed' }) as const;
  let history = addHistoryEntry([], entry('a', 1));
  history = addHistoryEntry(history, entry('b', 2));
  history = addHistoryEntry(history, entry('b', 3));
  assert.deepEqual(history.map((h) => h.id), ['b', 'a']);
  for (let i = 0; i < 300; i += 1) history = addHistoryEntry(history, entry(`n${i}`, 10 + i));
  assert.equal(history.length, MAX_HISTORY);
});

test('recents de-duplicate, skip breaks and follow their preset', () => {
  let recents = addRecent([], plain);
  recents = addRecent(recents, repeat);
  recents = addRecent(recents, plain);
  assert.equal(recents.length, 2);
  assert.equal(recents[0].repeat, null);
  assert.equal(addRecent(recents, makeSpec({ kind: 'break', durationMs: MIN })).length, 2);
  const preset = STARTER_PRESETS[0];
  recents = addRecent(recents, presetToSpec(preset));
  assert.equal(syncRecents(recents, preset.id, { ...preset, durationMs: MIN })[0].durationMs, MIN);
  assert.equal(syncRecents(recents, preset.id, null).length, 2);
  for (let i = 1; i < 10; i += 1) recents = addRecent(recents, makeSpec({ durationMs: i * MIN }));
  assert.equal(recents.length, MAX_RECENTS);
});

test('focus count covers only sessions completed today', () => {
  const now = new Date(2026, 5, 10, 12);
  const at = (d: Date, status: 'completed' | 'stopped' = 'completed') => ({
    id: String(d.getTime()) + status,
    spec: makeSpec({ kind: 'focus', durationMs: MIN }),
    actualMs: MIN,
    finishedAtMs: d.getTime(),
    status,
  });
  const history = [
    at(new Date(2026, 5, 10, 0, 1)),
    at(new Date(2026, 5, 9, 23, 59)),
    at(new Date(2026, 5, 10, 9), 'stopped'),
  ];
  assert.equal(countCompletedToday(history, 'focus', now), 1);
});

test('clock changes are detected, normal ticks and small corrections are not', () => {
  const before = { wallMs: T0, steadyMs: 500 };
  assert.equal(detectClockShift(before, { wallMs: T0 + 1000, steadyMs: 1500 }), 0);
  assert.equal(detectClockShift(before, { wallMs: T0 + 1800, steadyMs: 1500 }), 0);
  assert.equal(detectClockShift(before, { wallMs: T0 + 1000 + 60 * MIN, steadyMs: 1500 }), 60 * MIN);
  assert.equal(detectClockShift(before, { wallMs: T0 + 1000 - 60 * MIN, steadyMs: 1500 }), -60 * MIN);
});

test('time left never exceeds the phase, even if the clock went back while closed', () => {
  const [phase] = buildPhases(plain);
  assert.equal(clampEnd(T0 + 10 * MIN, phase, T0), T0 + 10 * MIN);
  assert.equal(clampEnd(T0 + 10 * MIN, phase, T0 - 600 * MIN), T0 - 600 * MIN + 25 * MIN);
});

test('the countdown wakes just after each displayed second changes', () => {
  assert.equal(msUntilNextSecond(24_999), 1004);
  assert.equal(msUntilNextSecond(25_000), 1005);
  assert.equal(msUntilNextSecond(24_300), 305);
});

test('the last ten seconds tick once each, in step with the numbers', () => {
  assert.equal(finalCountdownSecond(10_995), null);
  assert.equal(finalCountdownSecond(10_000), 10);
  assert.equal(finalCountdownSecond(9_995), 10);
  assert.equal(finalCountdownSecond(995), 1);
  assert.equal(finalCountdownSecond(0), null);
  // Coming back in the middle of a second waits for the next one
  assert.equal(finalCountdownSecond(7_400), null);
});
