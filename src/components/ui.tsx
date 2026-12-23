import { Feather } from '@expo/vector-icons';
import { NavigationBar } from 'expo-navigation-bar';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, FONT_FAMILY } from '../constants/theme';
import { useHoldRepeat } from '../hooks/useHoldRepeat';
import { triggerSelectionHaptic } from '../services/haptics';

/** Black page with a back button, a title and an optional action on the right. */
export function Screen({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <StatusBar style="light" hidden={false} />
      {Platform.OS === 'android' ? <NavigationBar hidden={false} style="light" /> : null}
      <View style={styles.header}>
        <IconButton
          icon="chevron-left"
          size={24}
          color={COLORS.foreground}
          label="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
        <Text style={styles.headerTitle} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.headerAction}>{action}</View>
      </View>
      {children}
    </SafeAreaView>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  size = 20,
  color = COLORS.muted,
}: {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  onPress: () => void;
  size?: number;
  color?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      <Feather name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'text';
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'outline' && styles.buttonOutline,
        variant === 'text' && styles.buttonText,
        disabled && variant === 'primary' && styles.buttonDisabled,
        pressed && (variant === 'primary' ? styles.buttonPressed : styles.pressed),
      ]}
    >
      <Text
        style={[
          styles.buttonLabel,
          variant === 'primary' && styles.buttonLabelPrimary,
          variant === 'text' && styles.buttonLabelText,
          disabled && styles.buttonLabelDisabled,
        ]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** The web version of Switch has a coloured thumb unless told otherwise. */
const WEB_SWITCH_PROPS = Platform.OS === 'web' ? { activeThumbColor: COLORS.background } : null;

export function MonoSwitch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ false: COLORS.faint, true: COLORS.foreground }}
      thumbColor={value ? COLORS.background : COLORS.muted}
      ios_backgroundColor={COLORS.faint}
      accessibilityLabel={label}
      {...WEB_SWITCH_PROPS}
    />
  );
}

export function SectionLabel({ children }: { children: string }) {
  return (
    <Text style={styles.sectionLabel} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** A row of mutually exclusive options. Wraps when it runs out of width. */
export function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  /** Read by screen readers before each option. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              triggerSelectionHaptic();
              onChange(option.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={`${label}: ${option.label}`}
            style={({ pressed }) => [
              styles.choice,
              selected && styles.choiceSelected,
              pressed && !selected && styles.pressed,
            ]}
          >
            <Text
              style={[styles.choiceLabel, selected && styles.choiceLabelSelected]}
              maxFontSizeMultiplier={1.3}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Label on the left, − value + on the right. */
export function StepperRow({
  label,
  hint,
  valueLabel,
  onStep,
  canStep,
}: {
  label: string;
  hint?: string;
  valueLabel: string;
  onStep: (delta: number) => void;
  canStep: (delta: number) => boolean;
}) {
  const holdProps = useHoldRepeat(onStep, canStep);
  const button = (delta: 1 | -1) => {
    const disabled = !canStep(delta);
    return (
      <Pressable
        {...holdProps(delta)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${delta > 0 ? 'Increase' : 'Decrease'} ${label}`}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          styles.iconButton,
          disabled && styles.dimmed,
          pressed && styles.pressed,
        ]}
      >
        <Feather name={delta > 0 ? 'plus' : 'minus'} size={18} color={COLORS.foreground} />
      </Pressable>
    );
  };
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <View style={styles.stepper}>
        {button(-1)}
        <Text style={styles.stepperValue} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2}>
          {valueLabel}
        </Text>
        {button(1)}
      </View>
    </View>
  );
}

/** Asks before something is deleted. Works the same on phones and the web. */
export function ConfirmBar({
  title,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={styles.confirm} accessibilityLiveRegion="polite">
      <Text style={styles.rowLabel}>{title}</Text>
      <View style={styles.confirmButtons}>
        <View style={styles.flex}>
          <Button label="Cancel" variant="outline" onPress={onCancel} />
        </View>
        <View style={styles.flex}>
          <Button label={confirmLabel} onPress={onConfirm} />
        </View>
      </View>
    </View>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.rowLabel}>{title}</Text>
      <Text style={[styles.rowHint, styles.emptyBody]}>{body}</Text>
    </View>
  );
}

const text = { fontFamily: FONT_FAMILY, color: COLORS.foreground } as const;

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 40 },
  footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 20, gap: 8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitle: {
    ...text,
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '500',
    letterSpacing: 0.4,
  },
  headerAction: { minWidth: 48, alignItems: 'flex-end' },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: COLORS.surfacePressed },
  dimmed: { opacity: 0.25 },
  button: {
    height: 54,
    borderRadius: 27,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimary: { backgroundColor: COLORS.foreground },
  buttonOutline: { borderWidth: 1, borderColor: COLORS.subtle },
  buttonText: { height: 48 },
  buttonDisabled: { backgroundColor: COLORS.disabledBg },
  buttonPressed: { opacity: 0.84 },
  buttonLabel: { ...text, fontSize: 16, fontWeight: '500', letterSpacing: 0.4 },
  buttonLabelPrimary: { color: COLORS.background, fontWeight: '600' },
  buttonLabelText: { color: COLORS.muted, fontSize: 14 },
  buttonLabelDisabled: { color: COLORS.muted },
  sectionLabel: {
    ...text,
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: 24,
    marginBottom: 10,
  },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.faint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceSelected: { backgroundColor: COLORS.foreground, borderColor: COLORS.foreground },
  choiceLabel: { ...text, color: COLORS.muted, fontSize: 14, fontWeight: '500' },
  choiceLabelSelected: { color: COLORS.background },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    paddingVertical: 8,
    gap: 12,
  },
  rowText: { flex: 1, gap: 4 },
  rowLabel: { ...text, fontSize: 16 },
  rowHint: { ...text, color: COLORS.muted, fontSize: 13, lineHeight: 18 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepperValue: {
    ...text,
    minWidth: 68,
    textAlign: 'center',
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  confirm: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 20,
    gap: 16,
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.surfacePressed,
  },
  confirmButtons: { flexDirection: 'row', alignSelf: 'stretch', gap: 12 },
  empty: { alignItems: 'center', paddingTop: 96, paddingHorizontal: 32, gap: 8 },
  emptyBody: { textAlign: 'center' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.faint },
});
