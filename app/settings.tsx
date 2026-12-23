import { Feather } from '@expo/vector-icons';
import { NavigationBar } from 'expo-navigation-bar';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, FONT_FAMILY } from '../src/constants/theme';
import { useTimer } from '../src/context/TimerContext';
import { triggerSelectionHaptic } from '../src/services/haptics';
import { stopSound } from '../src/services/sound';
import { SOUND_OPTIONS, type SoundId } from '../src/types/timer';

export default function SettingsScreen() {
  const router = useRouter();
  const { settings, updateSettings, selectSound } = useTimer();

  useEffect(() => {
    return () => {
      stopSound();
    };
  }, []);

  const handleToggle = (key: 'soundEnabled' | 'vibrationEnabled' | 'keepScreenAwake', value: boolean) => {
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
        {/* Completion Sound */}
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowLabel}>Completion Sound</Text>
            <Text style={styles.rowHint}>Play a gentle tone when time is up</Text>
          </View>
          <Switch
            value={settings.soundEnabled}
            onValueChange={(v) => handleToggle('soundEnabled', v)}
            trackColor={{ false: COLORS.faint, true: COLORS.foreground }}
            thumbColor={settings.soundEnabled ? COLORS.background : COLORS.muted}
            ios_backgroundColor={COLORS.faint}
            accessibilityLabel="Completion Sound"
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
          <Switch
            value={settings.vibrationEnabled}
            onValueChange={(v) => handleToggle('vibrationEnabled', v)}
            trackColor={{ false: COLORS.faint, true: COLORS.foreground }}
            thumbColor={settings.vibrationEnabled ? COLORS.background : COLORS.muted}
            ios_backgroundColor={COLORS.faint}
            accessibilityLabel="Vibration"
          />
        </View>

        <View style={styles.divider} />

        {/* Keep Screen Awake */}
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowLabel}>Keep Screen Awake</Text>
            <Text style={styles.rowHint}>Prevent sleep while countdown is running</Text>
          </View>
          <Switch
            value={settings.keepScreenAwake}
            onValueChange={(v) => handleToggle('keepScreenAwake', v)}
            trackColor={{ false: COLORS.faint, true: COLORS.foreground }}
            thumbColor={settings.keepScreenAwake ? COLORS.background : COLORS.muted}
            ios_backgroundColor={COLORS.faint}
            accessibilityLabel="Keep Screen Awake"
          />
        </View>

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
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.faint,
  },
  footnote: {
    color: COLORS.subtle,
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 28,
  },
});
