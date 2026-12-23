import { Feather } from '@expo/vector-icons';
import { NavigationBar } from 'expo-navigation-bar';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DurationPicker } from '../src/components/DurationPicker';
import { Button, Choice, MonoSwitch } from '../src/components/ui';
import { COLORS, FONT_FAMILY } from '../src/constants/theme';
import { useTimer } from '../src/context/TimerContext';
import { triggerSelectionHaptic } from '../src/services/haptics';
import { getNotificationsAllowed } from '../src/services/notifications';
import { stopSound } from '../src/services/sound';
import { type DigitSize, type DigitSpacing, SOUND_OPTIONS, type SoundId } from '../src/types/timer';
import { durationToMs } from '../src/utils/time';

const SIZE_OPTIONS: readonly { value: DigitSize; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
];

const SPACING_OPTIONS: readonly { value: DigitSpacing; label: string }[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'normal', label: 'Normal' },
  { value: 'wide', label: 'Wide' },
];

const OPENING_OPTIONS = [
  { value: 'last', label: 'Last used' },
  { value: 'fixed', label: 'Always the same' },
] as const;

export default function SettingsScreen() {
  const router = useRouter();
  const { settings, updateSettings, selectSound, configuredDuration, setConfiguredMs } = useTimer();
  const [alertsBlocked, setAlertsBlocked] = useState(false);

  // Checked again on return, in case the user just changed it in the system settings
  useEffect(() => {
    const check = () =>
      void getNotificationsAllowed().then((allowed) => setAlertsBlocked(allowed === false));
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, []);

  const setDefaultDuration = (durationMs: number | null) => {
    if (durationMs !== null && durationMs < 1000) return;
    updateSettings({ defaultDurationMs: durationMs });
    if (durationMs !== null) setConfiguredMs(durationMs);
  };

  useEffect(() => {
    return () => {
      stopSound();
    };
  }, []);

  const handleToggle = (key: 'soundEnabled' | 'vibrationEnabled' | 'keepScreenAwake' | 'autoHideControls', value: boolean) => {
    triggerSelectionHaptic();
    if (key === 'soundEnabled' && !value) {
      stopSound();
    }
    updateSettings({ [key]: value });
  };

  const handleSoundSelect = (soundId: SoundId) => {
    triggerSelectionHaptic();
    selectSound(soundId);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="light" hidden={false} />
      {Platform.OS === 'android' ? <NavigationBar hidden={false} style="light" /> : null}

      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Feather name="chevron-left" size={24} color={COLORS.foreground} />
        </Pressable>
        <Text style={styles.headerTitle} allowFontScaling={false}>
          Settings
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {alertsBlocked ? (
          <View style={styles.warning}>
            <Text style={styles.rowLabel}>Notifications are off</Text>
            <Text style={styles.rowHint}>
              Your timer can&apos;t ring while the phone is locked or another app is open.
            </Text>
            <Button
              label="Open system settings"
              variant="outline"
              onPress={() => void Linking.openSettings()}
            />
          </View>
        ) : null}

        {/* Completion Sound */}
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowLabel}>Completion Sound</Text>
            <Text style={styles.rowHint}>Play a gentle tone when time is up</Text>
          </View>
          <MonoSwitch
            label="Completion Sound"
            value={settings.soundEnabled}
            onChange={(v) => handleToggle('soundEnabled', v)}
          />
        </View>

        {/* Sound Selection */}
        <View style={[styles.soundSection, !settings.soundEnabled && styles.sectionDisabled]}>
          <Text style={styles.sectionLabel}>Sound</Text>
          <View style={styles.soundList}>
            {SOUND_OPTIONS.map((option) => {
              const selected = settings.soundId === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => handleSoundSelect(option.id)}
                  disabled={!settings.soundEnabled}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: !settings.soundEnabled }}
                  accessibilityLabel={`${option.label}, ${option.description}`}
                  style={({ pressed }) => [
                    styles.soundRow,
                    pressed && settings.soundEnabled && styles.pressed,
                  ]}
                >
                  <View style={styles.rowText}>
                    <Text
                      style={[
                        styles.soundLabel,
                        selected && styles.soundLabelSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                    <Text style={styles.rowHint}>{option.description}</Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      selected && styles.radioOuterSelected,
                    ]}
                  >
                    {selected ? <View style={styles.radioInner} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.divider} />

        {/* Vibration */}
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowLabel}>Vibration</Text>
            <Text style={styles.rowHint}>Vibrate when the countdown finishes</Text>
          </View>
          <MonoSwitch
            label="Vibration"
            value={settings.vibrationEnabled}
            onChange={(v) => handleToggle('vibrationEnabled', v)}
          />
        </View>

        <View style={styles.divider} />

        {/* Keep Screen Awake */}
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowLabel}>Keep Screen Awake</Text>
            <Text style={styles.rowHint}>Prevent sleep while countdown is running</Text>
          </View>
          <MonoSwitch
            label="Keep Screen Awake"
            value={settings.keepScreenAwake}
            onChange={(v) => handleToggle('keepScreenAwake', v)}
          />
        </View>

        <View style={styles.divider} />

        {/* Auto-hide controls */}
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowLabel}>Hide Controls</Text>
            <Text style={styles.rowHint}>Show only the numbers after a few seconds</Text>
          </View>
          <MonoSwitch
            label="Hide Controls"
            value={settings.autoHideControls}
            onChange={(v) => handleToggle('autoHideControls', v)}
          />
        </View>

        <View style={styles.divider} />

        {/* Countdown appearance */}
        <View style={styles.group}>
          <Text style={styles.sectionLabel}>Number size</Text>
          <Choice
            label="Number size"
            options={SIZE_OPTIONS}
            value={settings.digitSize}
            onChange={(digitSize) => updateSettings({ digitSize })}
          />
        </View>
        <View style={styles.group}>
          <Text style={styles.sectionLabel}>Number spacing</Text>
          <Choice
            label="Number spacing"
            options={SPACING_OPTIONS}
            value={settings.digitSpacing}
            onChange={(digitSpacing) => updateSettings({ digitSpacing })}
          />
        </View>

        {/* Duration shown when the app opens */}
        <View style={styles.group}>
          <Text style={styles.sectionLabel}>Duration when the app opens</Text>
          <Choice
            label="Duration when the app opens"
            options={OPENING_OPTIONS}
            value={settings.defaultDurationMs === null ? 'last' : 'fixed'}
            onChange={(value) =>
              setDefaultDuration(
                value === 'last' ? null : Math.max(1000, durationToMs(configuredDuration)),
              )
            }
          />
          {settings.defaultDurationMs === null ? null : (
            <DurationPicker valueMs={settings.defaultDurationMs} onChange={setDefaultDuration} />
          )}
        </View>

        <Button
          label="Show tips again"
          variant="text"
          onPress={() => {
            updateSettings({ introSeen: false });
            router.dismissTo('/');
          }}
        />

        <Text style={styles.footnote}>
          When the app is in the background or your device is locked, completion alerts are delivered through native system notifications.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: COLORS.surfacePressed,
  },
  headerTitle: {
    color: COLORS.foreground,
    fontFamily: FONT_FAMILY,
    fontSize: 17,
    fontWeight: '500',
    letterSpacing: 0.4,
  },
  headerSpacer: {
    width: 44,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 40,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 18,
    gap: 16,
  },
  rowText: {
    flex: 1,
    gap: 4,
  },
  rowLabel: {
    color: COLORS.foreground,
    fontFamily: FONT_FAMILY,
    fontSize: 16,
    fontWeight: '400',
  },
  rowHint: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '400',
  },
  soundSection: {
    paddingTop: 4,
    paddingBottom: 14,
  },
  sectionDisabled: {
    opacity: 0.35,
  },
  sectionLabel: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  soundList: {
    gap: 2,
  },
  soundRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 10,
    gap: 16,
  },
  soundLabel: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '400',
  },
  soundLabelSelected: {
    color: COLORS.foreground,
    fontWeight: '500',
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: COLORS.foreground,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.foreground,
  },
  group: {
    paddingTop: 20,
    paddingBottom: 4,
  },
  warning: {
    borderWidth: 1,
    borderColor: COLORS.subtle,
    borderRadius: 16,
    padding: 16,
    marginBottom: 8,
    gap: 10,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.faint,
  },
  footnote: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 28,
  },
});
