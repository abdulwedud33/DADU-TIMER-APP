import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus, Platform } from 'react-native';
import {
  stopCompletionVibration,
  triggerCompletionVibration,
  triggerLightImpact,
  triggerMediumImpact,
} from '../services/haptics';
import {
  cancelCompletionNotification,
  configureNotifications,
  scheduleCompletionNotification,
} from '../services/notifications';
import { playCompletionSound, previewSound, stopSound } from '../services/sound';
import {
  loadSettings,
  loadTimerState,
  saveSettings,
  saveTimerState,
} from '../services/storage';
import {
  DEFAULT_DURATION,
  DEFAULT_SETTINGS,
  type DurationField,
  type PersistedTimerState,
  type SoundId,
  type TimerDuration,
  type TimerSettings,
  type TimerStatus,
} from '../types/timer';
import {
  adjustDurationField,
  calculateRemainingMs,
  durationToMs,
  msToDuration,
  presetMinutesToDuration,
} from '../utils/time';

const KEEP_AWAKE_TAG = 'dadu-timer-active';
const TICK_INTERVAL_MS = 100;
/**
 * If a timer expired more than this threshold while backgrounded,
 * the native OS notification already alerted the user, so we transition
 * cleanly to the completion screen without startlingly re-ringing.
 */
const BACKGROUND_ALERT_GRACE_MS = 2500;

interface TimerContextValue {
  isHydrated: boolean;
  configuredDuration: TimerDuration;
  status: TimerStatus;
  remainingMs: number;
  displayDuration: TimerDuration;
  settings: TimerSettings;
  adjustField: (field: DurationField, delta: number) => void;
  applyPresetMinutes: (minutes: number) => void;
  startTimer: () => boolean;
  pauseTimer: () => void;
  resumeTimer: () => void;
  resetTimer: () => void;
  restartTimer: () => void;
  returnToSetup: () => void;
  acknowledgeCompletion: () => void;
  updateSettings: (patch: Partial<TimerSettings>) => void;
  selectSound: (soundId: SoundId) => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

function createSessionId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const [isHydrated, setIsHydrated] = useState(false);
  const [configuredDuration, setConfiguredDuration] = useState<TimerDuration>(DEFAULT_DURATION);
  const [status, setStatus] = useState<TimerStatus>('idle');
  const [endTimestampMs, setEndTimestampMs] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(() => durationToMs(DEFAULT_DURATION));
  const [settings, setSettings] = useState<TimerSettings>(DEFAULT_SETTINGS);

  const sessionIdRef = useRef<string | null>(null);
  const completedSessionIdRef = useRef<string | null>(null);
  const settingsRef = useRef<TimerSettings>(settings);
  const statusRef = useRef<TimerStatus>(status);
  const endTimestampRef = useRef<number | null>(endTimestampMs);
  const configuredDurationRef = useRef<TimerDuration>(configuredDuration);

  settingsRef.current = settings;
  statusRef.current = status;
  endTimestampRef.current = endTimestampMs;
  configuredDurationRef.current = configuredDuration;

  const persistState = useCallback((next: PersistedTimerState) => {
    void saveTimerState(next);
  }, []);

  const acknowledgeCompletion = useCallback(() => {
    stopSound();
    stopCompletionVibration();
  }, []);

  const handleCompletion = useCallback(
    (sessionId: string | null, expiredAtMs: number | null) => {
      // Guard strictly against duplicate completion events for the same session
      if (sessionId && completedSessionIdRef.current === sessionId) {
        return;
      }
      if (sessionId) {
        completedSessionIdRef.current = sessionId;
      }

      setStatus('completed');
      setRemainingMs(0);
      setEndTimestampMs(null);
      statusRef.current = 'completed';
      endTimestampRef.current = null;

      void cancelCompletionNotification();

      persistState({
        configuredDuration: configuredDurationRef.current,
        status: 'completed',
        endTimestampMs: null,
        remainingMsOnPause: 0,
        sessionId,
      });

      const elapsedSinceExpiry = expiredAtMs ? Date.now() - expiredAtMs : 0;
      const shouldPlayInAppAlerts =
        AppState.currentState === 'active' && elapsedSinceExpiry <= BACKGROUND_ALERT_GRACE_MS;

      if (shouldPlayInAppAlerts) {
        const currentSettings = settingsRef.current;
        if (currentSettings.soundEnabled) {
          void playCompletionSound(currentSettings.soundId);
        }
        if (currentSettings.vibrationEnabled) {
          triggerCompletionVibration();
        }
      }
    },
    [persistState],
  );

  // Configure notifications & hydrate persisted settings and timer state on mount
  useEffect(() => {
    configureNotifications();
    let mounted = true;

    async function hydrate() {
      const [loadedSettings, loadedState] = await Promise.all([
        loadSettings(),
        loadTimerState(),
      ]);

      if (!mounted) return;

      setSettings(loadedSettings);
      settingsRef.current = loadedSettings;
      setConfiguredDuration(loadedState.configuredDuration);
      configuredDurationRef.current = loadedState.configuredDuration;
      sessionIdRef.current = loadedState.sessionId;

      if (loadedState.status === 'running' && loadedState.endTimestampMs !== null) {
        const remaining = calculateRemainingMs(loadedState.endTimestampMs, Date.now());
        if (remaining > 0) {
          setEndTimestampMs(loadedState.endTimestampMs);
          endTimestampRef.current = loadedState.endTimestampMs;
          setRemainingMs(remaining);
          setStatus('running');
          statusRef.current = 'running';
          void scheduleCompletionNotification(
            loadedState.endTimestampMs,
            loadedSettings.soundEnabled,
          );
        } else {
          // Expired while app was closed — transition cleanly to completed without startling replay
          completedSessionIdRef.current = loadedState.sessionId;
          setStatus('completed');
          statusRef.current = 'completed';
          setRemainingMs(0);
          setEndTimestampMs(null);
          endTimestampRef.current = null;
        }
      } else if (loadedState.status === 'paused' && loadedState.remainingMsOnPause > 0) {
        setStatus('paused');
        statusRef.current = 'paused';
        setRemainingMs(loadedState.remainingMsOnPause);
        setEndTimestampMs(null);
        endTimestampRef.current = null;
      } else if (loadedState.status === 'completed') {
        completedSessionIdRef.current = loadedState.sessionId;
        setStatus('completed');
        statusRef.current = 'completed';
        setRemainingMs(0);
        setEndTimestampMs(null);
        endTimestampRef.current = null;
      } else {
        setStatus('idle');
        statusRef.current = 'idle';
        setRemainingMs(durationToMs(loadedState.configuredDuration));
        setEndTimestampMs(null);
        endTimestampRef.current = null;
      }

      setIsHydrated(true);
    }

    void hydrate();

    return () => {
      mounted = false;
      stopSound();
      stopCompletionVibration();
      if (Platform.OS !== 'web') {
        void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
      }
    };
  }, []);

  // Timestamp-driven countdown sync loop (never decrements a JS counter)
  useEffect(() => {
    if (status !== 'running' || endTimestampMs === null) {
      return;
    }

    const syncRemaining = () => {
      const target = endTimestampRef.current;
      if (target === null || statusRef.current !== 'running') return;

      const remaining = calculateRemainingMs(target, Date.now());
      if (remaining <= 0) {
        handleCompletion(sessionIdRef.current, target);
      } else {
        setRemainingMs(remaining);
      }
    };

    syncRemaining();
    const intervalId = setInterval(syncRemaining, TICK_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [status, endTimestampMs, handleCompletion]);

  // Foreground / background AppState reconciliation
  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active' && statusRef.current === 'running') {
        const target = endTimestampRef.current;
        if (target !== null) {
          const remaining = calculateRemainingMs(target, Date.now());
          if (remaining <= 0) {
            handleCompletion(sessionIdRef.current, target);
          } else {
            setRemainingMs(remaining);
          }
        }
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription.remove();
    };
  }, [handleCompletion]);

  // Keep screen awake strictly while counting down and enabled in settings
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const shouldKeepAwake = status === 'running' && settings.keepScreenAwake;
    if (shouldKeepAwake) {
      void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    } else {
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    }

    return () => {
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [status, settings.keepScreenAwake]);

  const adjustField = useCallback(
    (field: DurationField, delta: number) => {
      setConfiguredDuration((prev) => {
        const next = adjustDurationField(prev, field, delta);
        if (statusRef.current === 'idle') {
          setRemainingMs(durationToMs(next));
          persistState({
            configuredDuration: next,
            status: 'idle',
            endTimestampMs: null,
            remainingMsOnPause: 0,
            sessionId: null,
          });
        }
        return next;
      });
    },
    [persistState],
  );

  const applyPresetMinutes = useCallback(
    (minutes: number) => {
      const next = presetMinutesToDuration(minutes);
      setConfiguredDuration(next);
      if (statusRef.current === 'idle') {
        setRemainingMs(durationToMs(next));
        persistState({
          configuredDuration: next,
          status: 'idle',
          endTimestampMs: null,
          remainingMsOnPause: 0,
          sessionId: null,
        });
      }
    },
    [persistState],
  );

  const launchCountdownWithDuration = useCallback(
    (totalMs: number, durationObj: TimerDuration): boolean => {
      if (totalMs <= 0) return false;

      acknowledgeCompletion();
      const newSessionId = createSessionId();
      const targetEnd = Date.now() + totalMs;

      sessionIdRef.current = newSessionId;
      completedSessionIdRef.current = null;
      endTimestampRef.current = targetEnd;
      statusRef.current = 'running';

      setEndTimestampMs(targetEnd);
      setRemainingMs(totalMs);
      setStatus('running');

      persistState({
        configuredDuration: durationObj,
        status: 'running',
        endTimestampMs: targetEnd,
        remainingMsOnPause: 0,
        sessionId: newSessionId,
      });

      void scheduleCompletionNotification(targetEnd, settingsRef.current.soundEnabled);
      return true;
    },
    [acknowledgeCompletion, persistState],
  );

  const startTimer = useCallback((): boolean => {
    const duration = configuredDurationRef.current;
    const totalMs = durationToMs(duration);
    if (totalMs <= 0) return false;
    triggerMediumImpact();
    return launchCountdownWithDuration(totalMs, duration);
  }, [launchCountdownWithDuration]);

  const pauseTimer = useCallback(() => {
    if (statusRef.current !== 'running' || endTimestampRef.current === null) return;
    triggerLightImpact();

    const exactRemaining = calculateRemainingMs(endTimestampRef.current, Date.now());
    if (exactRemaining <= 0) {
      handleCompletion(sessionIdRef.current, endTimestampRef.current);
      return;
    }

    endTimestampRef.current = null;
    statusRef.current = 'paused';
    setEndTimestampMs(null);
    setRemainingMs(exactRemaining);
    setStatus('paused');

    void cancelCompletionNotification();

    persistState({
      configuredDuration: configuredDurationRef.current,
      status: 'paused',
      endTimestampMs: null,
      remainingMsOnPause: exactRemaining,
      sessionId: sessionIdRef.current,
    });
  }, [handleCompletion, persistState]);

  const resumeTimer = useCallback(() => {
    if (statusRef.current !== 'paused') return;
    triggerLightImpact();

    const resumeMs = Math.max(0, remainingMs);
    if (resumeMs <= 0) {
      handleCompletion(sessionIdRef.current, Date.now());
      return;
    }

    const targetEnd = Date.now() + resumeMs;
    endTimestampRef.current = targetEnd;
    statusRef.current = 'running';
    setEndTimestampMs(targetEnd);
    setStatus('running');

    void scheduleCompletionNotification(targetEnd, settingsRef.current.soundEnabled);

    persistState({
      configuredDuration: configuredDurationRef.current,
      status: 'running',
      endTimestampMs: targetEnd,
      remainingMsOnPause: 0,
      sessionId: sessionIdRef.current,
    });
  }, [handleCompletion, persistState, remainingMs]);

  const resetTimer = useCallback(() => {
    triggerMediumImpact();
    acknowledgeCompletion();
    void cancelCompletionNotification();

    const duration = configuredDurationRef.current;
    const totalMs = durationToMs(duration);

    sessionIdRef.current = null;
    completedSessionIdRef.current = null;
    endTimestampRef.current = null;
    statusRef.current = 'paused';

    setEndTimestampMs(null);
    setRemainingMs(totalMs);
    setStatus('paused');

    persistState({
      configuredDuration: duration,
      status: 'paused',
      endTimestampMs: null,
      remainingMsOnPause: totalMs,
      sessionId: null,
    });
  }, [acknowledgeCompletion, persistState]);

  const restartTimer = useCallback(() => {
    triggerMediumImpact();
    const duration = configuredDurationRef.current;
    const totalMs = durationToMs(duration);
    launchCountdownWithDuration(totalMs, duration);
  }, [launchCountdownWithDuration]);

  const returnToSetup = useCallback(() => {
    triggerLightImpact();
    acknowledgeCompletion();
    void cancelCompletionNotification();

    const duration = configuredDurationRef.current;
    const totalMs = durationToMs(duration);

    sessionIdRef.current = null;
    completedSessionIdRef.current = null;
    endTimestampRef.current = null;
    statusRef.current = 'idle';

    setEndTimestampMs(null);
    setRemainingMs(totalMs);
    setStatus('idle');

    persistState({
      configuredDuration: duration,
      status: 'idle',
      endTimestampMs: null,
      remainingMsOnPause: 0,
      sessionId: null,
    });
  }, [acknowledgeCompletion, persistState]);

  const updateSettings = useCallback((patch: Partial<TimerSettings>) => {
    setSettings((prev) => {
      const next: TimerSettings = { ...prev, ...patch };
      settingsRef.current = next;
      void saveSettings(next);

      // Reschedule active notification if sound setting toggled while running
      if (
        typeof patch.soundEnabled === 'boolean' &&
        statusRef.current === 'running' &&
        endTimestampRef.current !== null
      ) {
        void scheduleCompletionNotification(endTimestampRef.current, next.soundEnabled);
      }

      return next;
    });
  }, []);

  const selectSound = useCallback(
    (soundId: SoundId) => {
      updateSettings({ soundId });
      if (settingsRef.current.soundEnabled) {
        void previewSound(soundId);
      }
    },
    [updateSettings],
  );

  const displayDuration = useMemo(() => {
    if (status === 'completed') {
      return { hours: 0, minutes: 0, seconds: 0 };
    }
    return msToDuration(remainingMs);
  }, [status, remainingMs]);

  const value = useMemo<TimerContextValue>(
    () => ({
      isHydrated,
      configuredDuration,
      status,
      remainingMs,
      displayDuration,
      settings,
      adjustField,
      applyPresetMinutes,
      startTimer,
      pauseTimer,
      resumeTimer,
      resetTimer,
      restartTimer,
      returnToSetup,
      acknowledgeCompletion,
      updateSettings,
      selectSound,
    }),
    [
      isHydrated,
      configuredDuration,
      status,
      remainingMs,
      displayDuration,
      settings,
      adjustField,
      applyPresetMinutes,
      startTimer,
      pauseTimer,
      resumeTimer,
      resetTimer,
      restartTimer,
      returnToSetup,
      acknowledgeCompletion,
      updateSettings,
      selectSound,
    ],
  );

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) {
    throw new Error('useTimer must be used within a TimerProvider');
  }
  return ctx;
}
