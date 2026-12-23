import { useCallback, useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONT_FAMILY } from '../constants/theme';
import { triggerSelectionHaptic } from '../services/haptics';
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

const HOLD_DELAY_MS = 380;
const HOLD_REPEAT_MS = 85;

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
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;
  const holdTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onStepRef = useRef(onStep);
  const valueRef = useRef(value);
  const prevValueRef = useRef(value);

  onStepRef.current = onStep;
  valueRef.current = value;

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

  const stopHold = useCallback(() => {
    if (holdTimeoutRef.current) {
      clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopHold();
    };
  }, [stopHold]);

  const startHold = useCallback(
    (delta: number) => {
      stopHold();
      const canAdvance = (delta < 0 && valueRef.current > min) || (delta > 0 && valueRef.current < max);
      if (!canAdvance) return;

      triggerSelectionHaptic();
      onStepRef.current(delta);

      holdTimeoutRef.current = setTimeout(() => {
        holdIntervalRef.current = setInterval(() => {
          const stillCan =
            (delta < 0 && valueRef.current > min) || (delta > 0 && valueRef.current < max);
          if (!stillCan) {
            stopHold();
            return;
          }
          triggerSelectionHaptic();
          onStepRef.current(delta);
        }, HOLD_REPEAT_MS);
      }, HOLD_DELAY_MS);
    },
    [max, min, stopHold],
  );

  const canDecrement = value > min;
  const canIncrement = value < max;

  return (
    <View style={styles.row}>
      <Pressable
        onPressIn={() => startHold(-1)}
        onPressOut={stopHold}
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
        onPressIn={() => startHold(1)}
        onPressOut={stopHold}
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
