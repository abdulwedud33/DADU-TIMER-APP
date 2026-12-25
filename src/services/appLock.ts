import { requireOptionalNativeModule } from 'expo';
import { createUnlockCode, type VolumeKey } from '../utils/unlockCode';

interface AppLockModule {
  lock(): Promise<void>;
  unlock(): Promise<void>;
  close(): Promise<void>;
  addListener(
    event: 'onVolumeKey',
    listener: (event: { key: VolumeKey }) => void,
  ): { remove(): void };
}

/** Local native module in modules/app-lock. Android only. */
const AppLock = requireOptionalNativeModule<AppLockModule>('AppLock');

/**
 * Where this is false (iOS, browser, Expo Go) the volume keys can't be read, so a
 * locked countdown would have no way out. The normal controls are shown there instead.
 */
export const canLockApp = AppLock !== null;

/** Asks Android to pin the app, and starts listening for the volume keys. */
export function lockApp(): void {
  void AppLock?.lock().catch(() => {});
}

export function unlockApp(): void {
  void AppLock?.unlock().catch(() => {});
}

export function closeApp(): void {
  void AppLock?.close().catch(() => {});
}

/** Calls back when volume up, up, down is pressed while the app is locked. */
export function listenForUnlockCode(onUnlock: () => void): () => void {
  const enter = createUnlockCode();
  const subscription = AppLock?.addListener('onVolumeKey', ({ key }) => {
    if (enter(key, performance.now())) onUnlock();
  });
  return () => subscription?.remove();
}
