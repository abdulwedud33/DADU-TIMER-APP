import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONT_FAMILY } from '../constants/theme';
import { useHoldRepeat } from '../hooks/useHoldRepeat';
import type { DurationField } from '../types/timer';
import {
  adjustDurationField,
  durationToMs,
  formatTwoDigits,
  MAX_HOURS,
  MAX_MINUTES,
  MAX_SECONDS,
  msToDuration,
} from '../utils/time';

const FIELDS: readonly { field: DurationField; label: string; max: number }[] = [
  { field: 'hours', label: 'Hours', max: MAX_HOURS },
  { field: 'minutes', label: 'Minutes', max: MAX_MINUTES },
  { field: 'seconds', label: 'Seconds', max: MAX_SECONDS },
];

/** Compact version of the setup screen's three numbers, for use inside forms. */
export function DurationPicker({
  valueMs,
  onChange,
}: {
  valueMs: number;
  onChange: (valueMs: number) => void;
}) {
  const duration = msToDuration(valueMs);
  return (
    <View style={styles.row}>
      {FIELDS.map(({ field, label, max }) => (
        <Column
          key={field}
          label={label}
          value={duration[field]}
          max={max}
          onStep={(delta) => onChange(durationToMs(adjustDurationField(duration, field, delta)))}
        />
      ))}
    </View>
  );
}

function Column({
  label,
  value,
  max,
  onStep,
}: {
  label: string;
  value: number;
  max: number;
  onStep: (delta: number) => void;
}) {
  const canStep = (delta: number) => (delta > 0 ? value < max : value > 0);
  const holdProps = useHoldRepeat(onStep, canStep);
  const button = (delta: 1 | -1) => (
    <Pressable
      {...holdProps(delta)}
      disabled={!canStep(delta)}
      accessibilityRole="button"
      accessibilityLabel={`${delta > 0 ? 'Increase' : 'Decrease'} ${label}`}
      accessibilityState={{ disabled: !canStep(delta) }}
      style={({ pressed }) => [
        styles.button,
        !canStep(delta) && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Feather name={delta > 0 ? 'plus' : 'minus'} size={18} color={COLORS.muted} />
    </Pressable>
  );
  return (
    <View style={styles.column}>
      {button(1)}
      <Text style={styles.value} allowFontScaling={false} accessibilityLabel={`${label}: ${value}`}>
        {formatTwoDigits(value)}
      </Text>
      {button(-1)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 20 },
  column: { alignItems: 'center', minWidth: 72 },
  button: {
    width: 56,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.25 },
  pressed: { backgroundColor: COLORS.surfacePressed },
  value: {
    color: COLORS.foreground,
    fontFamily: FONT_FAMILY,
    fontSize: 48,
    lineHeight: 56,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
});
