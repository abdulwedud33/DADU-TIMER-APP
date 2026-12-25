export type VolumeKey = 'up' | 'down';

const CODE: readonly VolumeKey[] = ['up', 'up', 'down'];
/** A longer pause between two presses starts the code again. */
export const MAX_PRESS_GAP_MS = 2000;

/** Returns a function to call on each press. It returns true when the code is complete. */
export function createUnlockCode(): (key: VolumeKey, atMs: number) => boolean {
  let recent: VolumeKey[] = [];
  let lastMs = -Infinity;
  return (key, atMs) => {
    if (atMs - lastMs > MAX_PRESS_GAP_MS) recent = [];
    lastMs = atMs;
    recent = [...recent, key].slice(-CODE.length);
    const complete = recent.length === CODE.length && recent.every((k, i) => k === CODE[i]);
    if (complete) recent = [];
    return complete;
  };
}
