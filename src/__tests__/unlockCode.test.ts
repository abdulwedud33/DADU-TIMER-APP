import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createUnlockCode, MAX_PRESS_GAP_MS, type VolumeKey } from '../utils/unlockCode.ts';

const press = (keys: string, gapMs = 300) => {
  const code = createUnlockCode();
  return [...keys].map((k, i) => code((k === 'u' ? 'up' : 'down') as VolumeKey, i * gapMs));
};

test('up, up, down unlocks on the last press', () => {
  assert.deepEqual(press('uud'), [false, false, true]);
});

test('other orders do not unlock', () => {
  for (const keys of ['ud', 'udu', 'duu', 'udd', 'ddd', 'uuu', 'udud']) {
    assert.ok(!press(keys).includes(true), keys);
  }
});

test('extra presses before the code do not block it', () => {
  assert.equal(press('duuud').at(-1), true);
});

test('a long pause starts again', () => {
  assert.ok(press('uud', MAX_PRESS_GAP_MS).includes(true));
  assert.ok(!press('uud', MAX_PRESS_GAP_MS + 1).includes(true));
});

test('the code must be entered in full each time', () => {
  assert.deepEqual(press('uudd'), [false, false, true, false]);
});
