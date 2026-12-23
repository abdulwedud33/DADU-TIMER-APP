import { Feather } from '@expo/vector-icons';
import { NavigationBar } from 'expo-navigation-bar';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CountdownStack } from '../src/components/CountdownStack';
import { Button } from '../src/components/ui';
import { COLORS, FONT_FAMILY } from '../src/constants/theme';
import { useTimer } from '../src/context/TimerContext';
import { triggerSelectionHaptic } from '../src/services/haptics';
import { formatDurationLabel } from '../src/utils/session';

const CONTROLS_AUTO_HIDE_MS = 3000;
/** On screens shorter than this, full-size numbers would run under the controls. */
const FULL_SIZE_MIN_HEIGHT = 740;

export default function CountdownScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const {
    status,
    displayDuration,
    pauseTimer,
    resumeTimer,
    resetTimer,
    restartTimer,
    returnToSetup,
    acknowledgeCompletion,
    startPaired,
    run,
    phase,
    settings,
  } = useTimer();
  const { autoHideControls } = settings;

  const [controlsVisible, setControlsVisible] = useState(false);
  const [confirmResetVisible, setConfirmResetVisible] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);

  const controlsOpacity = useRef(new Animated.Value(0)).current;
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isRunning = status === 'running';
  const isPaused = status === 'paused';
  const isCompleted = status === 'completed';

  const clearHideTimer = useCallback(() => {
    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }
  }, []);

  const hideControls = useCallback(() => {
    clearHideTimer();
    setConfirmResetVisible(false);
    Animated.timing(controlsOpacity, {
      toValue: 0,
      duration: 220,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setControlsVisible(false);
      }
    });
  }, [clearHideTimer, controlsOpacity]);

  const scheduleAutoHide = useCallback(() => {
    clearHideTimer();
    if (!autoHideControls) return;
    hideTimeoutRef.current = setTimeout(() => {
      hideControls();
    }, CONTROLS_AUTO_HIDE_MS);
  }, [autoHideControls, clearHideTimer, hideControls]);

  const showControls = useCallback(
    (autoHide: boolean) => {
      clearHideTimer();
      setControlsVisible(true);
      Animated.timing(controlsOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
      if (autoHide) {
        scheduleAutoHide();
      }
    },
    [clearHideTimer, controlsOpacity, scheduleAutoHide],
  );

  // Sync control visibility cleanly with timer state transitions
  useEffect(() => {
    if (isPaused) {
      showControls(false);
    } else if (isRunning) {
      // Keep running countdown pure and distraction-free, unless the user wants controls to stay
      if (autoHideControls) hideControls();
      else showControls(false);
    } else if (isCompleted) {
      clearHideTimer();
      setConfirmResetVisible(false);
      setControlsVisible(false);
      controlsOpacity.setValue(0);
    }
  }, [
    isPaused,
    isRunning,
    isCompleted,
    autoHideControls,
    showControls,
    hideControls,
    clearHideTimer,
    controlsOpacity,
  ]);

  // Cleanup auto-hide timer on unmount
  useEffect(() => {
    return () => {
      clearHideTimer();
    };
  }, [clearHideTimer]);

  // If timer returns to idle externally, navigate back to setup
  useFocusEffect(
    useCallback(() => {
      if (status === 'idle') {
        router.dismissTo('/');
      }
    }, [status, router]),
  );

  const handleBackToSetup = useCallback(() => {
    clearHideTimer();
    setConfirmResetVisible(false);
    // Going idle navigates back, see above
    returnToSetup();
  }, [clearHideTimer, returnToSetup]);

  // Android hardware back button handling
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (confirmResetVisible) {
        setConfirmResetVisible(false);
        if (isRunning) scheduleAutoHide();
        return true;
      }
      if (isRunning && !controlsVisible) {
        // First back press during fullscreen countdown reveals controls instead of abruptly exiting
        showControls(true);
        return true;
      }
      handleBackToSetup();
      return true;
    });

    return () => subscription.remove();
  }, [
    confirmResetVisible,
    isRunning,
    controlsVisible,
    scheduleAutoHide,
    showControls,
    handleBackToSetup,
  ]);

  const handleScreenPress = () => {
    if (isCompleted) {
      // Tapping anywhere immediately silences completion audio & vibration
      acknowledgeCompletion();
      return;
    }

    if (confirmResetVisible) {
      setConfirmResetVisible(false);
      if (isRunning) scheduleAutoHide();
      return;
    }

    if (isRunning) {
      if (controlsVisible) {
        hideControls();
      } else {
        showControls(true);
      }
    }
  };

  const handlePauseOrResume = () => {
    if (isRunning) {
      pauseTimer();
    } else if (isPaused) {
      resumeTimer();
    }
  };

  const handleResetTap = () => {
    triggerSelectionHaptic();
    clearHideTimer();
    setConfirmResetVisible(true);
  };

  const handleCancelReset = () => {
    triggerSelectionHaptic();
    setConfirmResetVisible(false);
    if (isRunning) {
      scheduleAutoHide();
    }
  };

  const handleConfirmReset = () => {
    setConfirmResetVisible(false);
    resetTimer();
  };

  const handleRestart = () => {
    restartTimer();
  };

  const spec = run?.spec ?? null;
  const rounds = spec?.repeat?.count ?? 1;
  const isBreak = phase?.kind === 'break' || spec?.kind === 'break';
  // Quiet line above the numbers. Always there for repeats; otherwise only with the controls.
  const progress = rounds > 1 && phase ? `${phase.round} / ${rounds}` : null;
  const title = isBreak
    ? 'BREAK'
    : controlsVisible || isPaused
      ? (spec?.name ?? (spec?.kind === 'focus' ? 'Focus' : null))
      : null;
  const pairLabel = spec?.pairMs
    ? `${spec.kind === 'focus' ? 'Start Break' : 'Start Focus'} · ${formatDurationLabel(spec.pairMs)}`
    : null;

  const shouldHideSystemBars = isRunning && !controlsVisible && !confirmResetVisible;

  return (
    <View style={styles.container}>
      <StatusBar
        style="light"
        hidden={shouldHideSystemBars}
        animated
      />
      {Platform.OS === 'android' ? (
        <NavigationBar hidden={shouldHideSystemBars} style="light" />
      ) : null}

      {/* Full-screen tap target — keeps numbers completely unobstructed */}
      <Pressable
        style={[styles.canvas, isCompleted && { paddingBottom: footerHeight }]}
        onPress={handleScreenPress}
        accessibilityRole="button"
        accessibilityLabel={
          isCompleted
            ? 'Silence completion alert'
            : isRunning
              ? controlsVisible
                ? 'Hide timer controls'
                : 'Show timer controls'
              : 'Countdown display'
        }
      >
        <CountdownStack
          duration={displayDuration}
          dimmed={isPaused}
          size={settings.digitSize}
          spacing={settings.digitSpacing}
          reservedHeight={
            isCompleted ? footerHeight + insets.top : Math.max(0, FULL_SIZE_MIN_HEIGHT - height)
          }
        />
      </Pressable>

      {/* Subtle state line: paused, break, name and current repetition */}
      {!isCompleted && (isPaused || title || progress) ? (
        <View
          pointerEvents="none"
          style={[styles.pausedBadgeContainer, { top: Math.max(insets.top + 20, 44) }]}
        >
          {isPaused ? (
            <Text style={styles.pausedText} allowFontScaling={false}>
              PAUSED
            </Text>
          ) : null}
          {title || progress ? (
            <Text
              style={styles.progressText}
              allowFontScaling={false}
              numberOfLines={1}
              accessibilityLabel={[
                title,
                progress && phase ? `Repetition ${phase.round} of ${rounds}` : null,
              ]
                .filter(Boolean)
                .join(', ')}
            >
              {[title, progress].filter(Boolean).join('   ')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Running / Paused overlay controls (never shift or obstruct numbers) */}
      {(controlsVisible || isPaused) && !isCompleted && !confirmResetVisible ? (
        <Animated.View
          pointerEvents={controlsVisible || isPaused ? 'box-none' : 'none'}
          style={[
            styles.controlsBar,
            {
              opacity: controlsOpacity,
              paddingBottom: Math.max(insets.bottom + 20, 32),
            },
          ]}
        >
          <Pressable
            onPress={handleBackToSetup}
            accessibilityRole="button"
            accessibilityLabel="Back to Setup"
            style={({ pressed }) => [styles.secondaryAction, pressed && styles.actionPressed]}
          >
            <Feather name="chevron-left" size={20} color={COLORS.muted} />
            <Text style={styles.secondaryActionText} allowFontScaling={false}>
              Setup
            </Text>
          </Pressable>

          <Pressable
            onPress={handlePauseOrResume}
            accessibilityRole="button"
            accessibilityLabel={isRunning ? 'Pause timer' : 'Resume timer'}
            style={({ pressed }) => [styles.primaryAction, pressed && styles.primaryActionPressed]}
          >
            <Feather
              name={isRunning ? 'pause' : 'play'}
              size={18}
              color={COLORS.background}
            />
            <Text style={styles.primaryActionText} allowFontScaling={false}>
              {isRunning ? 'Pause' : 'Resume'}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleResetTap}
            accessibilityRole="button"
            accessibilityLabel="Reset timer"
            style={({ pressed }) => [styles.secondaryAction, pressed && styles.actionPressed]}
          >
            <Feather name="rotate-ccw" size={18} color={COLORS.muted} />
            <Text style={styles.secondaryActionText} allowFontScaling={false}>
              Reset
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}

      {/* Monochrome confirmation bar to prevent accidental resets */}
      {confirmResetVisible && !isCompleted ? (
        <View
          style={[
            styles.confirmBar,
            { paddingBottom: Math.max(insets.bottom + 20, 32) },
          ]}
        >
          <Text style={styles.confirmTitle} allowFontScaling={false}>
            Reset countdown?
          </Text>
          <View style={styles.confirmButtons}>
            <Pressable
              onPress={handleCancelReset}
              accessibilityRole="button"
              accessibilityLabel="Cancel reset"
              style={({ pressed }) => [styles.confirmCancel, pressed && styles.actionPressed]}
            >
              <Text style={styles.confirmCancelText} allowFontScaling={false}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={handleConfirmReset}
              accessibilityRole="button"
              accessibilityLabel="Confirm reset"
              style={({ pressed }) => [
                styles.confirmProceed,
                pressed && styles.primaryActionPressed,
              ]}
            >
              <Text style={styles.confirmProceedText} allowFontScaling={false}>
                Reset
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Completion state: TIME'S UP!, Restart, and Back to Setup */}
      {isCompleted ? (
        <View
          pointerEvents="box-none"
          onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
          style={[
            styles.completionFooter,
            { paddingBottom: Math.max(insets.bottom + 24, 36) },
          ]}
        >
          <Text style={styles.timesUpText} allowFontScaling={false}>
            TIME&apos;S UP!
          </Text>

          {pairLabel ? (
            <View style={styles.pairButton}>
              <Button label={pairLabel} variant="outline" onPress={startPaired} />
            </View>
          ) : null}

          <Pressable
            onPress={handleRestart}
            accessibilityRole="button"
            accessibilityLabel="Restart countdown"
            style={({ pressed }) => [
              styles.restartButton,
              pressed && styles.primaryActionPressed,
            ]}
          >
            <Text style={styles.restartButtonText} allowFontScaling={false}>
              Restart
            </Text>
          </Pressable>

          <Pressable
            onPress={handleBackToSetup}
            accessibilityRole="button"
            accessibilityLabel="Back to Setup"
            style={({ pressed }) => [
              styles.backToSetupButton,
              pressed && styles.actionPressed,
            ]}
          >
            <Text style={styles.backToSetupText} allowFontScaling={false}>
              Back to Setup
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  canvas: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pausedBadgeContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 6,
  },
  pausedText: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 5,
  },
  progressText: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    letterSpacing: 1.5,
    paddingHorizontal: 32,
  },
  pairButton: {
    width: '100%',
    marginBottom: 12,
  },
  controlsBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingTop: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
  },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minWidth: 132,
    height: 50,
    paddingHorizontal: 24,
    borderRadius: 25,
    backgroundColor: COLORS.foreground,
  },
  primaryActionPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.98 }],
  },
  primaryActionText: {
    color: COLORS.background,
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 84,
    height: 48,
    paddingHorizontal: 12,
    borderRadius: 24,
  },
  actionPressed: {
    backgroundColor: COLORS.surfacePressed,
  },
  secondaryActionText: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '500',
  },
  confirmBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 28,
    paddingTop: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    alignItems: 'center',
    gap: 16,
  },
  confirmTitle: {
    color: COLORS.foreground,
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '400',
    letterSpacing: 0.5,
  },
  confirmButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    width: '100%',
  },
  confirmCancel: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '500',
  },
  confirmProceed: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.foreground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmProceedText: {
    color: COLORS.background,
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '600',
  },
  completionFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingTop: 18,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
  },
  timesUpText: {
    color: COLORS.foreground,
    fontFamily: FONT_FAMILY,
    fontSize: 18,
    fontWeight: '500',
    letterSpacing: 5,
    marginBottom: 24,
  },
  restartButton: {
    width: '100%',
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.foreground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restartButtonText: {
    color: COLORS.background,
    fontFamily: FONT_FAMILY,
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  backToSetupButton: {
    marginTop: 12,
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backToSetupText: {
    color: COLORS.muted,
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: 0.4,
  },
});
