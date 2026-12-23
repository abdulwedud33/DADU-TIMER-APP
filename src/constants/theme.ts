import { Platform } from 'react-native';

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

/**
 * Computes balanced, responsive font sizing for the three vertically stacked
 * fullscreen numbers so they fill any phone or tablet cleanly without clipping.
 */
export function getCountdownMetrics(width: number, height: number) {
  const safeWidth = Math.max(320, width);
  const safeHeight = Math.max(480, height);

  // Reserve modest vertical breathing room so three giant rows sit harmoniously
  const byHeight = Math.floor(safeHeight * 0.245);
  const byWidth = Math.floor(safeWidth * 0.56);
  const fontSize = Math.max(96, Math.min(260, byHeight, byWidth));
  const lineHeight = Math.round(fontSize * 1.04);
  const rowGap = Math.max(4, Math.round(safeHeight * 0.014));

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
