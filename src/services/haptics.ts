import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

let vibrationTimer: ReturnType<typeof setTimeout> | null = null;

export function triggerSelectionHaptic(): void {
  if (Platform.OS === 'web') return;
  void Haptics.selectionAsync().catch(() => {});
}

export function triggerLightImpact(): void {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function triggerMediumImpact(): void {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

/** Three strong pulses per round, in step with the 3-second rounds of the finish sound. */
const VIBRATION_ROUND = [600, 200, 600, 200, 800];
const VIBRATION_ROUND_GAP_MS = 600;
export const FINISH_VIBRATION_ROUNDS = 4;

/** Android pattern: wait, vibrate, wait, vibrate… */
export function vibrationPattern(rounds: number): number[] {
  const pattern: number[] = [];
  for (let round = 0; round < rounds; round += 1) {
    pattern.push(round === 0 ? 0 : VIBRATION_ROUND_GAP_MS, ...VIBRATION_ROUND);
  }
  return pattern;
}

/** Vibrates for the given rounds, or until stopCompletionVibration() is called. */
export function triggerCompletionVibration(rounds = FINISH_VIBRATION_ROUNDS): void {
  if (Platform.OS === 'web') return;

  stopCompletionVibration();

  try {
    if (Platform.OS === 'android') {
      Vibration.vibrate(vibrationPattern(rounds), false);
      return;
    }
    // iOS has one fixed pulse, so repeat it once per second
    let pulsesLeft = rounds * 3;
    const pulse = () => {
      Vibration.vibrate();
      pulsesLeft -= 1;
      vibrationTimer = pulsesLeft > 0 ? setTimeout(pulse, 1000) : null;
    };
    pulse();
  } catch {
    // Ignore on devices without vibration hardware
  }
}

export function stopCompletionVibration(): void {
  if (vibrationTimer) {
    clearTimeout(vibrationTimer);
    vibrationTimer = null;
  }
  if (Platform.OS === 'web') return;
  try {
    Vibration.cancel();
  } catch {
    // Ignore
  }
}
