import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { COLORS, FONT_FAMILY, getCountdownMetrics } from '../constants/theme';
import type { TimerDuration } from '../types/timer';
import { formatTwoDigits } from '../utils/time';

interface CountdownStackProps {
  duration: TimerDuration;
  dimmed?: boolean;
}

/**
 * The signature fullscreen display:
 * Exactly three vertically stacked, enormous pure-white monospaced numbers
 * on a pure-black canvas. Zero labels, zero colons, zero separators, zero borders.
 */
export function CountdownStack({ duration, dimmed = false }: CountdownStackProps) {
  const { width, height } = useWindowDimensions();
  const { fontSize, lineHeight, rowGap } = getCountdownMetrics(width, height);

  const hoursText = formatTwoDigits(duration.hours);
  const minutesText = formatTwoDigits(duration.minutes);
  const secondsText = formatTwoDigits(duration.seconds);

  const digitStyle = [
    styles.digit,
    {
      fontSize,
      lineHeight,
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
    letterSpacing: -2,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
