import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONT_FAMILY } from '../constants/theme';
import { useHoldRepeat } from '../hooks/useHoldRepeat';
import { formatTwoDigits } from '../utils/time';

interface NumericSelectorRowProps {
  value: number;
  min: number;
  max: number;
  accessibilityUnit: 'Hours' | 'Minutes' | 'Seconds';
  fontSize: number;
  lineHeight: number;
  numberMinWidth: number;
  onStep: (delta: number) => void;
}

/**
 * A single minimalist numeric selector row: [ − ]   00   [ + ]
 * Strictly displays NO visible unit label (no HOURS / MINUTES / SECONDS).
 * Supports single taps and smooth press-and-hold rapid adjustment.
 */
export function NumericSelectorRow({
  value,
  min,
  max,
  accessibilityUnit,
  fontSize,
  lineHeight,
  numberMinWidth,
  onStep,
}: NumericSelectorRowProps) {
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [opacityAnim] = useState(() => new Animated.Value(1));
  const prevValueRef = useRef(value);

  const holdProps = useHoldRepeat(
    onStep,
    (delta) => (delta < 0 && value > min) || (delta > 0 && value < max),
  );

  // Subtle transition when value changes
  useEffect(() => {
    if (prevValueRef.current !== value) {
      prevValueRef.current = value;
      scaleAnim.setValue(0.95);
      opacityAnim.setValue(0.65);
      Animated.parallel([
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 140,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [value, scaleAnim, opacityAnim]);

  const canDecrement = value > min;
  const canIncrement = value < max;

  return (
    <View style={styles.row}>
      <Pressable
        {...holdProps(-1)}
        disabled={!canDecrement}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`Decrease ${accessibilityUnit}`}
        accessibilityState={{ disabled: !canDecrement }}
        style={({ pressed }) => [
          styles.controlButton,
          !canDecrement && styles.controlDisabled,
          pressed && canDecrement && styles.controlPressed,
        ]}
      >
        <Text
          style={[styles.controlSymbol, !canDecrement && styles.controlSymbolDisabled]}
          allowFontScaling={false}
        >
          −
        </Text>
      </Pressable>

      <Animated.View
        style={[
          styles.numberWrap,
          {
            minWidth: numberMinWidth,
            opacity: opacityAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
        accessible
        accessibilityLabel={`${accessibilityUnit}: ${formatTwoDigits(value)}`}
      >
        <Text
          style={[
            styles.numberText,
            {
              fontSize,
              lineHeight,
            },
          ]}
          maxFontSizeMultiplier={1}
          allowFontScaling={false}
        >
          {formatTwoDigits(value)}
        </Text>
      </Animated.View>

      <Pressable
        {...holdProps(1)}
        disabled={!canIncrement}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`Increase ${accessibilityUnit}`}
        accessibilityState={{ disabled: !canIncrement }}
        style={({ pressed }) => [
          styles.controlButton,
          !canIncrement && styles.controlDisabled,
          pressed && canIncrement && styles.controlPressed,
        ]}
      >
        <Text
          style={[styles.controlSymbol, !canIncrement && styles.controlSymbolDisabled]}
          allowFontScaling={false}
        >
          +
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  controlButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlPressed: {
    backgroundColor: COLORS.surfacePressed,
  },
  controlDisabled: {
    opacity: 0.22,
  },
  controlSymbol: {
    color: COLORS.muted,
    fontSize: 32,
    fontWeight: '300',
    lineHeight: 36,
    textAlign: 'center',
    includeFontPadding: false,
  },
  controlSymbolDisabled: {
    color: COLORS.subtle,
  },
  numberWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: {
    color: COLORS.foreground,
    fontFamily: FONT_FAMILY,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.5,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
