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

/**
 * Triggers a calm, unmistakable completion vibration pattern using native haptics
 * and device vibration, cancellable immediately when the user acknowledges completion.
 */
export function triggerCompletionVibration(): void {
  if (Platform.OS === 'web') return;

  stopCompletionVibration();

  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

  try {
    if (Platform.OS === 'android') {
      // Gentle rhythmic triple pulse: wait 0ms, vibrate 300ms, pause 250ms, vibrate 300ms, pause 250ms, vibrate 400ms
      Vibration.vibrate([0, 300, 250, 300, 250, 400], false);
    } else {
      // On iOS, Vibration.vibrate() triggers a standard pulse; follow up gently once
      Vibration.vibrate();
      vibrationTimer = setTimeout(() => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        vibrationTimer = null;
      }, 900);
    }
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
