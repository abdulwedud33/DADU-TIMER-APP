import { Platform } from 'react-native';
import type { DigitSize, DigitSpacing } from '../types/timer';

export const COLORS = {
  background: '#000000',
  foreground: '#FFFFFF',
  muted: '#8A8A8A',
  subtle: '#4D4D4D',
  faint: '#1F1F1F',
  surface: '#121212',
  surfacePressed: '#242424',
  disabledBg: '#1C1C1C',
  disabledText: '#555555',
} as const;

export const FONT_FAMILY = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

export const FONT_FAMILY_LIGHT = Platform.select({
  ios: 'System',
  android: 'sans-serif-light',
  default: 'System',
});

const DIGIT_SCALE: Record<DigitSize, number> = { small: 0.65, medium: 0.82, large: 1 };
const DIGIT_GAP: Record<DigitSpacing, number> = { compact: 0, normal: 0.014, wide: 0.05 };
export const DIGIT_LETTER_SPACING: Record<DigitSpacing, number> = {
  compact: -6,
  normal: -2,
  wide: 8,
};

/**
 * Computes balanced, responsive font sizing for the three vertically stacked
 * fullscreen numbers so they fill any phone or tablet cleanly without clipping.
 */
export function getCountdownMetrics(
  width: number,
  height: number,
  size: DigitSize = 'large',
  spacing: DigitSpacing = 'normal',
) {
  const safeWidth = Math.max(320, width);
  const safeHeight = Math.max(320, height);

  // Reserve modest vertical breathing room so three giant rows sit harmoniously
  const byHeight = Math.floor(safeHeight * 0.245);
  const byWidth = Math.floor(safeWidth * 0.56);
  const largest = Math.max(72, Math.min(260, byHeight, byWidth));
  const fontSize = Math.round(largest * DIGIT_SCALE[size]);
  const lineHeight = Math.round(fontSize * 1.04);
  const rowGap = Math.round(safeHeight * DIGIT_GAP[spacing]);

  return { fontSize, lineHeight, rowGap };
}

/**
 * Computes responsive sizing for the three-row Setup screen numeric selectors.
 */
export function getSetupMetrics(width: number, height: number) {
  const safeWidth = Math.max(320, width);
  const safeHeight = Math.max(520, height);

  const byHeight = Math.floor(safeHeight * 0.135);
  const byWidth = Math.floor(safeWidth * 0.29);
  const fontSize = Math.max(64, Math.min(136, byHeight, byWidth));
  const lineHeight = Math.round(fontSize * 1.08);
  const rowGap = Math.max(8, Math.round(safeHeight * 0.018));
  const numberMinWidth = Math.round(fontSize * 1.55);

  return { fontSize, lineHeight, rowGap, numberMinWidth };
}
