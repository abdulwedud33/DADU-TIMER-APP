import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  COLORS,
  DIGIT_LETTER_SPACING,
  FONT_FAMILY,
  getCountdownMetrics,
} from '../constants/theme';
import type { DigitSize, DigitSpacing, TimerDuration } from '../types/timer';
import { formatTwoDigits } from '../utils/time';

interface CountdownStackProps {
  duration: TimerDuration;
  dimmed?: boolean;
  size?: DigitSize;
  spacing?: DigitSpacing;
  /** Height taken up by other content, so the numbers shrink instead of overlapping it. */
  reservedHeight?: number;
}

/**
 * The signature fullscreen display:
 * Exactly three vertically stacked, enormous pure-white monospaced numbers
 * on a pure-black canvas. Zero labels, zero colons, zero separators, zero borders.
 */
export function CountdownStack({
  duration,
  dimmed = false,
  size,
  spacing = 'normal',
  reservedHeight = 0,
}: CountdownStackProps) {
  const { width, height } = useWindowDimensions();
  const { fontSize, lineHeight, rowGap } = getCountdownMetrics(
    width,
    height - reservedHeight,
    size,
    spacing,
  );

  const hoursText = formatTwoDigits(duration.hours);
  const minutesText = formatTwoDigits(duration.minutes);
  const secondsText = formatTwoDigits(duration.seconds);

  const digitStyle = [
    styles.digit,
    {
      fontSize,
      lineHeight,
      letterSpacing: DIGIT_LETTER_SPACING[spacing],
      opacity: dimmed ? 0.86 : 1,
    },
  ];

  return (
    <View
      style={[styles.container, { gap: rowGap }]}
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`${duration.hours} hours, ${duration.minutes} minutes, ${duration.seconds} seconds remaining`}
    >
      <Text style={digitStyle} maxFontSizeMultiplier={1} allowFontScaling={false}>
        {hoursText}
      </Text>
      <Text style={digitStyle} maxFontSizeMultiplier={1} allowFontScaling={false}>
        {minutesText}
      </Text>
      <Text style={digitStyle} maxFontSizeMultiplier={1} allowFontScaling={false}>
        {secondsText}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: {
    color: COLORS.foreground,
    fontFamily: FONT_FAMILY,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    includeFontPadding: false,
  },
});
