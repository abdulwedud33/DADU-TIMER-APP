import Feather from '@expo/vector-icons/Feather';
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
import { IntroCard } from '../src/components/IntroCard';
import { NumericSelectorRow } from '../src/components/NumericSelectorRow';
import { COLORS, FONT_FAMILY, getSetupMetrics } from '../src/constants/theme';
import { useLibrary } from '../src/context/LibraryContext';
import { useTimer } from '../src/context/TimerContext';
import { triggerSelectionHaptic } from '../src/services/haptics';
import type { SessionSpec } from '../src/types/timer';
import { sessionDetail, sessionLabel } from '../src/utils/session';
import {
  durationsEqual,
  isDurationZero,
  MAX_HOURS,
  MAX_MINUTES,
  MAX_SECONDS,
  PRESET_MINUTES,
  presetMinutesToDuration,
} from '../src/utils/time';

const TOOLS = [
  { label: 'Presets', href: '/presets' },
  { label: 'Repeat', href: '/repeat' },
  { label: 'Focus', href: '/focus' },
] as const;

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
    startSession,
    settings,
    updateSettings,
  } = useTimer();
  const { recents } = useLibrary();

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

  const handleStartRecent = (spec: SessionSpec) => {
    if (startSession(spec)) {
      router.push('/countdown');
    }
  };

  const handleOpen = (href: '/settings' | '/history' | (typeof TOOLS)[number]['href']) => {
    triggerSelectionHaptic();
    router.push(href);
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

      {/* Minimal top bar — history and settings */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => handleOpen('/history')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Open History"
          style={({ pressed }) => [styles.settingsButton, pressed && styles.settingsButtonPressed]}
        >
          <Feather name="clock" size={20} color={COLORS.muted} />
        </Pressable>
        <Pressable
          onPress={() => handleOpen('/settings')}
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

      {/* Recently used: one tap starts the timer */}
      {recents.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.recents}
          contentContainerStyle={styles.recentsContent}
        >
          {recents.map((spec, index) => {
            const label = sessionLabel(spec);
            const detail = sessionDetail(spec);
            return (
              <Pressable
                key={index}
                onPress={() => handleStartRecent(spec)}
                accessibilityRole="button"
                accessibilityLabel={`Start recent timer: ${label === detail ? label : `${label}, ${detail}`}`}
                style={({ pressed }) => [styles.recent, pressed && styles.settingsButtonPressed]}
              >
                <Feather name="play" size={11} color={COLORS.foreground} />
                <Text style={styles.recentText} allowFontScaling={false}>
                  {spec.repeat ? detail : label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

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

      {/* Everything beyond the basic timer lives one level down */}
      <View style={styles.tools}>
        {TOOLS.map((tool) => (
          <Pressable
            key={tool.href}
            onPress={() => handleOpen(tool.href)}
            accessibilityRole="button"
            accessibilityLabel={tool.label}
            style={({ pressed }) => [styles.tool, pressed && styles.settingsButtonPressed]}
          >
            <Text style={styles.toolText} allowFontScaling={false}>
              {tool.label}
            </Text>
          </Pressable>
        ))}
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

      {settings.introSeen ? null : (
        <IntroCard onDismiss={() => updateSettings({ introSeen: true })} />
      )}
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
    justifyContent: 'space-between',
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
  recents: {
    flexGrow: 0,
    marginBottom: 6,
  },
  recentsContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 8,
  },
  recent: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.surfacePressed,
    gap: 8,
  },
  recentText: {
    color: COLORS.foreground,
    fontFamily: FONT_FAMILY,
    fontSize: 14,
  },
  tools: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingBottom: 10,
  },
  tool: {
    minWidth: 88,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolText: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: 0.4,
  },
  presetsWrapper: {
    paddingBottom: 2,
  },
  presetsContent: {
    flexGrow: 1,
    justifyContent: 'center',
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
    color: COLORS.muted,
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
