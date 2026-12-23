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

let activePlayer: AudioPlayer | null = null;
let audioModeConfigured = false;
let repeatTimeout: ReturnType<typeof setTimeout> | null = null;
let releaseTimeout: ReturnType<typeof setTimeout> | null = null;

/** Longer than any sound. The player is freed after this, rather than held until the next one. */
const RELEASE_AFTER_MS = 5000;

function releaseLater(): void {
  if (releaseTimeout) clearTimeout(releaseTimeout);
  releaseTimeout = setTimeout(releaseActivePlayer, RELEASE_AFTER_MS);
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
  if (repeatTimeout) {
    clearTimeout(repeatTimeout);
    repeatTimeout = null;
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

export function stopSound(): void {
  releaseActivePlayer();
}

/**
 * Plays a sound once: previews in Settings, and the end of each repeat interval.
 */
export async function previewSound(soundId: SoundId): Promise<void> {
  try {
    releaseActivePlayer();
    await ensureAudioMode();
    const player = createAudioPlayer(SOUND_ASSETS[soundId]);
    activePlayer = player;
    player.volume = 0.8;
    player.play();
    releaseLater();
  } catch {
    // Gracefully ignore audio errors on unsupported devices
  }
}

/**
 * Plays the completion sound calmly (two gentle chimes spaced slightly apart)
 * and stops immediately whenever stopSound() is called.
 */
export async function playCompletionSound(soundId: SoundId): Promise<void> {
  try {
    releaseActivePlayer();
    await ensureAudioMode();
    const player = createAudioPlayer(SOUND_ASSETS[soundId]);
    activePlayer = player;
    player.volume = 0.85;
    player.play();

    // One gentle follow-up chime after 2.4s if not yet acknowledged
    repeatTimeout = setTimeout(() => {
      if (activePlayer === player) {
        try {
          void player.seekTo(0);
          player.play();
          releaseLater();
        } catch {
          // Ignore if player was disposed
        }
      }
      repeatTimeout = null;
    }, 2400);
  } catch {
    // Gracefully ignore audio errors on unsupported devices
  }
}
