import { Feather } from '@expo/vector-icons';
import { NavigationBar } from 'expo-navigation-bar';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NumericSelectorRow } from '../src/components/NumericSelectorRow';
import { COLORS, FONT_FAMILY, getSetupMetrics } from '../src/constants/theme';
import { useTimer } from '../src/context/TimerContext';
import { triggerSelectionHaptic } from '../src/services/haptics';
import {
  durationsEqual,
  isDurationZero,
  MAX_HOURS,
  MAX_MINUTES,
  MAX_SECONDS,
  PRESET_MINUTES,
  presetMinutesToDuration,
} from '../src/utils/time';

export default function SetupScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const { fontSize, lineHeight, rowGap, numberMinWidth } = getSetupMetrics(width, height);
  const {
    isHydrated,
    configuredDuration,
    status,
    adjustField,
    applyPresetMinutes,
    startTimer,
  } = useTimer();

  const didAutoRestoreRef = useRef(false);

  // Restore into the fullscreen countdown screen if the app reopened with an active session
  useEffect(() => {
    if (!isHydrated || didAutoRestoreRef.current) return;
    didAutoRestoreRef.current = true;
    if (status === 'running' || status === 'paused' || status === 'completed') {
      router.replace('/countdown');
    }
  }, [isHydrated, status, router]);

  const disabled = isDurationZero(configuredDuration);

  const handleStart = () => {
    if (disabled) return;
    const started = startTimer();
    if (started) {
      router.push('/countdown');
    }
  };

  const handleOpenSettings = () => {
    triggerSelectionHaptic();
    router.push('/settings');
  };

  const handlePresetPress = (minutes: number) => {
    triggerSelectionHaptic();
    applyPresetMinutes(minutes);
  };

  if (!isHydrated) {
    return <View style={styles.container} />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="light" hidden={false} />
      {Platform.OS === 'android' ? <NavigationBar hidden={false} style="light" /> : null}

      {/* Minimal top bar — subtle settings button only */}
      <View style={styles.topBar}>
        <Pressable
          onPress={handleOpenSettings}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Open Settings"
          style={({ pressed }) => [styles.settingsButton, pressed && styles.settingsButtonPressed]}
        >
          <Feather name="sliders" size={20} color={COLORS.muted} />
        </Pressable>
      </View>

      {/* Center hero: Three vertically stacked numeric selectors (no unit labels) */}
      <View style={[styles.selectorsContainer, { gap: rowGap }]}>
        <NumericSelectorRow
          value={configuredDuration.hours}
          min={0}
          max={MAX_HOURS}
          accessibilityUnit="Hours"
          fontSize={fontSize}
          lineHeight={lineHeight}
          numberMinWidth={numberMinWidth}
          onStep={(delta) => adjustField('hours', delta)}
        />
        <NumericSelectorRow
          value={configuredDuration.minutes}
          min={0}
          max={MAX_MINUTES}
          accessibilityUnit="Minutes"
          fontSize={fontSize}
          lineHeight={lineHeight}
          numberMinWidth={numberMinWidth}
          onStep={(delta) => adjustField('minutes', delta)}
        />
        <NumericSelectorRow
          value={configuredDuration.seconds}
          min={0}
          max={MAX_SECONDS}
          accessibilityUnit="Seconds"
          fontSize={fontSize}
          lineHeight={lineHeight}
          numberMinWidth={numberMinWidth}
          onStep={(delta) => adjustField('seconds', delta)}
        />
      </View>

      {/* Subtle quick-duration presets */}
      <View style={styles.presetsWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.presetsContent}
        >
          {PRESET_MINUTES.map((minutes) => {
            const presetDuration = presetMinutesToDuration(minutes);
            const isSelected = durationsEqual(configuredDuration, presetDuration);
            return (
              <Pressable
                key={minutes}
                onPress={() => handlePresetPress(minutes)}
                accessibilityRole="button"
                accessibilityLabel={`Set ${minutes} minute${minutes === 1 ? '' : 's'}`}
                accessibilityState={{ selected: isSelected }}
                style={({ pressed }) => [
                  styles.presetItem,
                  pressed && styles.presetItemPressed,
                ]}
              >
                <Text
                  style={[styles.presetText, isSelected && styles.presetTextSelected]}
                  allowFontScaling={false}
                >
                  {minutes}m
                </Text>
                <View style={[styles.presetDot, isSelected && styles.presetDotSelected]} />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Prominent pure-white Start button */}
      <View style={styles.footer}>
        <Pressable
          onPress={handleStart}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Start countdown"
          accessibilityState={{ disabled }}
          style={({ pressed }) => [
            styles.startButton,
            disabled && styles.startButtonDisabled,
            pressed && !disabled && styles.startButtonPressed,
          ]}
        >
          <Text
            style={[styles.startButtonText, disabled && styles.startButtonTextDisabled]}
            allowFontScaling={false}
          >
            Start
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    minHeight: 52,
  },
  settingsButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsButtonPressed: {
    backgroundColor: COLORS.surfacePressed,
  },
  selectorsContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  presetsWrapper: {
    paddingBottom: 24,
  },
  presetsContent: {
    paddingHorizontal: 24,
    gap: 8,
    alignItems: 'center',
  },
  presetItem: {
    minWidth: 48,
    height: 44,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  presetItemPressed: {
    backgroundColor: COLORS.surface,
  },
  presetText: {
    color: COLORS.subtle,
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.4,
  },
  presetTextSelected: {
    color: COLORS.foreground,
    fontWeight: '500',
  },
  presetDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    marginTop: 5,
    backgroundColor: 'transparent',
  },
  presetDotSelected: {
    backgroundColor: COLORS.foreground,
  },
  footer: {
    paddingHorizontal: 28,
    paddingBottom: 24,
  },
  startButton: {
    width: '100%',
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.foreground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startButtonPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.985 }],
  },
  startButtonDisabled: {
    backgroundColor: COLORS.disabledBg,
  },
  startButtonText: {
    color: COLORS.background,
    fontFamily: FONT_FAMILY,
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  startButtonTextDisabled: {
    color: COLORS.disabledText,
  },
});
