import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { SoundId } from '../types/timer';

const SOUND_ASSETS: Record<SoundId, number> = {
  chime: require('../../assets/sounds/chime.wav'),
  pulse: require('../../assets/sounds/pulse.wav'),
  zen: require('../../assets/sounds/zen.wav'),
  bell: require('../../assets/sounds/bell.wav'),
  marimba: require('../../assets/sounds/marimba.wav'),
  dawn: require('../../assets/sounds/dawn.wav'),
};

/** The same sounds repeated for about 12 seconds. Built by scripts/make-sounds.py. */
const FINISH_ASSETS: Record<SoundId, number> = {
  chime: require('../../assets/sounds/chime_long.wav'),
  pulse: require('../../assets/sounds/pulse_long.wav'),
  zen: require('../../assets/sounds/zen_long.wav'),
  bell: require('../../assets/sounds/bell_long.wav'),
  marimba: require('../../assets/sounds/marimba_long.wav'),
  dawn: require('../../assets/sounds/dawn_long.wav'),
};

let activePlayer: AudioPlayer | null = null;
let audioModeConfigured = false;
let releaseTimeout: ReturnType<typeof setTimeout> | null = null;

/** Longer than the sound. The player is freed after this, rather than held until the next one. */
const RELEASE_AFTER_MS = 5000;
const FINISH_RELEASE_AFTER_MS = 15_000;
/** Bumped by every play and stop, so a sound that is still loading can't start after a stop. */
let requestId = 0;

function releaseLater(afterMs: number): void {
  if (releaseTimeout) clearTimeout(releaseTimeout);
  releaseTimeout = setTimeout(releaseActivePlayer, afterMs);
}

async function ensureAudioMode(): Promise<void> {
  if (audioModeConfigured) return;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'duckOthers',
      shouldPlayInBackground: false,
    });
    audioModeConfigured = true;
  } catch {
    // Platform may not support full audio mode config (e.g., web)
  }
}

function releaseActivePlayer(): void {
  if (releaseTimeout) {
    clearTimeout(releaseTimeout);
    releaseTimeout = null;
  }
  if (activePlayer) {
    try {
      activePlayer.pause();
      activePlayer.remove();
    } catch {
      // Already released
    }
    activePlayer = null;
  }
}

async function playOnce(asset: number, volume: number, releaseAfterMs: number): Promise<void> {
  requestId += 1;
  const id = requestId;
  try {
    releaseActivePlayer();
    await ensureAudioMode();
    if (id !== requestId) return;
    const player = createAudioPlayer(asset);
    activePlayer = player;
    player.volume = volume;
    player.play();
    releaseLater(releaseAfterMs);
  } catch {
    // Gracefully ignore audio errors on unsupported devices
  }
}

export function stopSound(): void {
  requestId += 1;
  releaseActivePlayer();
}

/** Plays a sound once: previews in Settings, and the end of each repeat interval. */
export function previewSound(soundId: SoundId): Promise<void> {
  return playOnce(SOUND_ASSETS[soundId], 0.8, RELEASE_AFTER_MS);
}

/** Rings for about 12 seconds, or until stopSound() is called. */
export function playCompletionSound(soundId: SoundId): Promise<void> {
  return playOnce(FINISH_ASSETS[soundId], 1, FINISH_RELEASE_AFTER_MS);
}

/** Players for the last seconds. Kept apart so a tick never cuts off another sound. */
let tickPlayers: { low: AudioPlayer; high: AudioPlayer } | null = null;
let tickRelease: ReturnType<typeof setTimeout> | null = null;

function releaseTicks(): void {
  tickRelease = null;
  try {
    tickPlayers?.low.remove();
    tickPlayers?.high.remove();
  } catch {
    // Already released
  }
  tickPlayers = null;
}

/** Loads the ticks shortly before they are needed, so the first one is on time. */
export function prepareTicks(): void {
  if (tickRelease) clearTimeout(tickRelease);
  tickRelease = setTimeout(releaseTicks, RELEASE_AFTER_MS);
  if (tickPlayers) return;
  void ensureAudioMode();
  try {
    tickPlayers = {
      low: createAudioPlayer(require('../../assets/sounds/tick.wav')),
      high: createAudioPlayer(require('../../assets/sounds/tick_high.wav')),
    };
  } catch {
    // Gracefully ignore audio errors on unsupported devices
  }
}

/** One tick of the final countdown; the last three seconds are higher. */
export function playTick(secondsLeft: number): void {
  prepareTicks();
  const player = secondsLeft <= 3 ? tickPlayers?.high : tickPlayers?.low;
  if (!player) return;
  try {
    void player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // Gracefully ignore audio errors on unsupported devices
  }
}
