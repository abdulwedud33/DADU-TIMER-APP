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
  canLockApp,
  closeApp,
  listenForUnlockCode,
  lockApp,
  unlockApp,
} from '../services/appLock';
import {
  stopCompletionVibration,
  triggerCompletionVibration,
  triggerLightImpact,
  triggerMediumImpact,
} from '../services/haptics';
import {
  cancelAlerts,
  configureNotifications,
  dismissDeliveredAlerts,
  scheduleAlerts,
  whenAlertsSettled,
} from '../services/notifications';
import {
  playCompletionSound,
  playTick,
  prepareTicks,
  previewSound,
  stopSound,
} from '../services/sound';
import {
  loadSettings,
  loadTimerState,
  saveSettings,
  saveTimerState,
} from '../services/storage';
import {
  type ActiveRun,
  DEFAULT_DURATION,
  DEFAULT_SETTINGS,
  type DurationField,
  type PersistedTimerState,
  type SessionSpec,
  type SoundId,
  type TimerDuration,
  type TimerSettings,
  type TimerStatus,
} from '../types/timer';
import {
  buildAlerts,
  buildPhases,
  clampEnd,
  type ClockReading,
  countedMs,
  detectClockShift,
  FINAL_COUNTDOWN_SECONDS,
  finalCountdownSecond,
  makeSpec,
  msUntilNextSecond,
  type Phase,
  reconcile,
  resolveAlertSettings,
  totalWorkMs,
} from '../utils/session';
import {
  adjustDurationField,
  calculateRemainingMs,
  durationToMs,
  msToDuration,
  presetMinutesToDuration,
} from '../utils/time';
import { createId, useLibrary } from './LibraryContext';

const KEEP_AWAKE_TAG = 'dadu-timer-active';
/**
 * If a timer expired more than this threshold while backgrounded,
 * the native OS notification already alerted the user, so we transition
 * cleanly to the completion screen without startlingly re-ringing.
 */
const BACKGROUND_ALERT_GRACE_MS = 2500;
/** Sessions abandoned sooner than this are treated as a mis-tap, not history. */
const MIN_STOPPED_SESSION_MS = 10_000;

interface TimerContextValue {
  isHydrated: boolean;
  configuredDuration: TimerDuration;
  status: TimerStatus;
  /** True while counting down on Android: no controls, only the volume-key code stops it. */
  isLocked: boolean;
  remainingMs: number;
  displayDuration: TimerDuration;
  settings: TimerSettings;
  /** The session being counted down, or null on the setup screen. */
  run: ActiveRun | null;
  /** The repetition or break currently counting down. */
  phase: Phase | null;
  adjustField: (field: DurationField, delta: number) => void;
  applyPresetMinutes: (minutes: number) => void;
  setConfiguredMs: (durationMs: number) => void;
  startTimer: () => boolean;
  startSession: (spec: SessionSpec) => boolean;
  /** Starts the break offered after a focus session, or the focus after its break. */
  startPaired: () => void;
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

/** iOS reports "inactive" under Control Center or a call banner; the app is still in front. */
function isInForeground(): boolean {
  return AppState.currentState !== 'background';
}

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const { isReady: libraryReady, recordHistory, recordRecent } = useLibrary();
  const [isHydrated, setIsHydrated] = useState(false);
  const [configuredDuration, setConfiguredDuration] = useState<TimerDuration>(DEFAULT_DURATION);
  const [status, setStatus] = useState<TimerStatus>('idle');
  const [endTimestampMs, setEndTimestampMs] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(() => durationToMs(DEFAULT_DURATION));
  const [settings, setSettings] = useState<TimerSettings>(DEFAULT_SETTINGS);
  const [run, setRun] = useState<ActiveRun | null>(null);

  const isLocked = canLockApp && status === 'running';

  const sessionIdRef = useRef<string | null>(null);
  const completedSessionIdRef = useRef<string | null>(null);
  const settingsRef = useRef<TimerSettings>(DEFAULT_SETTINGS);
  const statusRef = useRef<TimerStatus>('idle');
  const endTimestampRef = useRef<number | null>(null);
  const configuredDurationRef = useRef<TimerDuration>(DEFAULT_DURATION);
  const runRef = useRef<ActiveRun | null>(null);
  /** Exact time left while paused; the state copy only changes once per second. */
  const pausedMsRef = useRef(0);

  /** When the app last came to the front. Anything that ended before then already rang. */
  const activeSinceRef = useRef(0);
  /** Last reading of both clocks while the app stayed open; null after any interruption. */
  const lastClockRef = useRef<ClockReading | null>(null);

  /** The last second that ticked, so none ticks twice. */
  const lastTickRef = useRef<number | null>(null);

  const persistState = useCallback((next: Omit<PersistedTimerState, 'run'>) => {
    void saveTimerState({ ...next, run: runRef.current });
  }, []);

  const updateRun = useCallback((next: ActiveRun | null) => {
    runRef.current = next;
    setRun(next);
  }, []);

  /** True if the app was in front when a countdown hit zero, so it should ring itself. */
  const shouldRingInApp = useCallback((endedAtMs: number) => {
    return (
      isInForeground() &&
      activeSinceRef.current <= endedAtMs &&
      Date.now() - endedAtMs <= BACKGROUND_ALERT_GRACE_MS
    );
  }, []);

  /** Re-renders only when the visible second changes, to save battery. */
  const showRemaining = useCallback((next: number) => {
    setRemainingMs((prev) => (Math.ceil(prev / 1000) === Math.ceil(next / 1000) ? prev : next));
  }, []);

  const scheduleRunAlerts = useCallback((endMs: number) => {
    const active = runRef.current;
    if (!active) return;
    scheduleAlerts(
      buildAlerts(active.spec, active.phaseIndex, endMs),
      resolveAlertSettings(active.spec, settingsRef.current),
    );
  }, []);

  /** Notes a session the user ended early. Does nothing if none is in progress. */
  const recordStopped = useCallback(() => {
    const active = runRef.current;
    const sessionId = sessionIdRef.current;
    if (!active || !sessionId || active.spec.kind === 'break') return;
    if (statusRef.current !== 'running' && statusRef.current !== 'paused') return;
    const remaining =
      endTimestampRef.current === null
        ? pausedMsRef.current
        : calculateRemainingMs(endTimestampRef.current, Date.now());
    const actualMs = countedMs(buildPhases(active.spec), active.phaseIndex, remaining);
    if (actualMs < MIN_STOPPED_SESSION_MS) return;
    recordHistory({
      id: sessionId,
      spec: active.spec,
      actualMs,
      finishedAtMs: Date.now(),
      status: 'stopped',
    });
  }, [recordHistory]);

  const recordCompleted = useCallback(
    (sessionId: string | null, finishedAtMs: number) => {
      const spec = runRef.current?.spec;
      if (!sessionId || !spec || spec.kind === 'break') return;
      recordHistory({
        id: sessionId,
        spec,
        actualMs: totalWorkMs(spec),
        finishedAtMs,
        status: 'completed',
      });
    },
    [recordHistory],
  );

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

      recordCompleted(sessionId, expiredAtMs ?? Date.now());

      persistState({
        configuredDuration: configuredDurationRef.current,
        status: 'completed',
        endTimestampMs: null,
        remainingMsOnPause: 0,
        sessionId,
      });

      // In the background, leave the system alert alone: it is what the user will hear
      if (isInForeground()) cancelAlerts();

      if (shouldRingInApp(expiredAtMs ?? Date.now())) {
        const alerts = resolveAlertSettings(runRef.current?.spec ?? null, settingsRef.current);
        if (alerts.soundId) void playCompletionSound(alerts.soundId);
        if (alerts.vibrate) triggerCompletionVibration();
      }
    },
    [persistState, recordCompleted, shouldRingInApp],
  );

  /** Handles a countdown reaching zero: next repetition or break, or completion. */
  const handlePhaseEnd = useCallback(
    (target: number) => {
      const active = runRef.current;
      if (!active) {
        handleCompletion(sessionIdRef.current, target);
        return;
      }
      const now = Date.now();
      const next = reconcile(buildPhases(active.spec), active.phaseIndex, target, now);
      if (next.completedAtMs !== null) {
        handleCompletion(sessionIdRef.current, next.completedAtMs);
        return;
      }

      updateRun({ ...active, phaseIndex: next.phaseIndex });
      endTimestampRef.current = next.endTimestampMs;
      setEndTimestampMs(next.endTimestampMs);
      setRemainingMs(calculateRemainingMs(next.endTimestampMs, now));
      persistState({
        configuredDuration: configuredDurationRef.current,
        status: 'running',
        endTimestampMs: next.endTimestampMs,
        remainingMsOnPause: 0,
        sessionId: sessionIdRef.current,
      });

      if (next.lastPhaseEndMs !== null && shouldRingInApp(next.lastPhaseEndMs)) {
        const alerts = resolveAlertSettings(active.spec, settingsRef.current);
        if (alerts.soundId) void previewSound(alerts.soundId);
        if (alerts.vibrate) triggerCompletionVibration(1);
      }
    },
    [handleCompletion, persistState, shouldRingInApp, updateRun],
  );

  // Configure notifications & hydrate persisted settings and timer state on mount
  useEffect(() => {
    // Presets and history load first, so a session that finished meanwhile can be recorded
    if (!libraryReady) return;
    configureNotifications();
    dismissDeliveredAlerts();
    activeSinceRef.current = Date.now();
    let mounted = true;

    async function hydrate() {
      const [loadedSettings, loadedState] = await Promise.all([
        loadSettings(),
        loadTimerState(),
      ]);

      if (!mounted) return;

      setSettings(loadedSettings);
      settingsRef.current = loadedSettings;
      const openingDuration =
        loadedState.status === 'idle' && loadedSettings.defaultDurationMs !== null
          ? msToDuration(loadedSettings.defaultDurationMs)
          : loadedState.configuredDuration;
      setConfiguredDuration(openingDuration);
      configuredDurationRef.current = openingDuration;
      sessionIdRef.current = loadedState.sessionId;

      if (loadedState.status !== 'idle') {
        // Data saved by version 1.0 has no run: it was always a plain timer
        updateRun(
          loadedState.run ?? {
            spec: makeSpec({
              durationMs: Math.max(1000, durationToMs(loadedState.configuredDuration)),
            }),
            phaseIndex: 0,
          },
        );
      }
      const restored = runRef.current;

      if (loadedState.status === 'running' && loadedState.endTimestampMs !== null && restored) {
        const now = Date.now();
        const next = reconcile(
          buildPhases(restored.spec),
          restored.phaseIndex,
          clampEnd(loadedState.endTimestampMs, buildPhases(restored.spec)[restored.phaseIndex], now),
          now,
        );
        if (next.completedAtMs === null) {
          updateRun({ ...restored, phaseIndex: next.phaseIndex });
          setEndTimestampMs(next.endTimestampMs);
          endTimestampRef.current = next.endTimestampMs;
          setRemainingMs(calculateRemainingMs(next.endTimestampMs, now));
          setStatus('running');
          statusRef.current = 'running';
          scheduleRunAlerts(next.endTimestampMs);
        } else {
          // Expired while app was closed — transition cleanly to completed without startling replay
          recordCompleted(loadedState.sessionId, next.completedAtMs);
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
        pausedMsRef.current = loadedState.remainingMsOnPause;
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
        updateRun(null);
        setRemainingMs(durationToMs(openingDuration));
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
  }, [libraryReady, recordCompleted, scheduleRunAlerts, updateRun]);

  /** Moves the end time, for example after the phone's clock was changed. */
  const moveEnd = useCallback(
    (nextEnd: number) => {
      endTimestampRef.current = nextEnd;
      setEndTimestampMs(nextEnd);
      scheduleRunAlerts(nextEnd);
      persistState({
        configuredDuration: configuredDurationRef.current,
        status: 'running',
        endTimestampMs: nextEnd,
        remainingMsOnPause: 0,
        sessionId: sessionIdRef.current,
      });
    },
    [persistState, scheduleRunAlerts],
  );

  /** Ticks through the last seconds while the app is open and the timer's sound is on. */
  const tickFinalSeconds = useCallback((remaining: number) => {
    const shown = Math.ceil(remaining / 1000);
    if (shown > FINAL_COUNTDOWN_SECONDS) lastTickRef.current = null;
    if (shown > FINAL_COUNTDOWN_SECONDS + 1 || !isInForeground()) return;
    if (!resolveAlertSettings(runRef.current?.spec ?? null, settingsRef.current).soundId) return;
    if (shown > FINAL_COUNTDOWN_SECONDS) {
      prepareTicks();
      return;
    }
    const second = finalCountdownSecond(remaining);
    if (second === null || second === lastTickRef.current) return;
    lastTickRef.current = second;
    playTick(second);
  }, []);

  /**
   * Compares the end time with the clock; never decrements a counter. Returns the
   * time left, or null if nothing is counting down any more.
   */
  const syncCountdown = useCallback((): number | null => {
    const target = endTimestampRef.current;
    if (target === null || statusRef.current !== 'running') return null;

    const clock: ClockReading = { wallMs: Date.now(), steadyMs: performance.now() };
    const shift = lastClockRef.current ? detectClockShift(lastClockRef.current, clock) : 0;
    lastClockRef.current = isInForeground() ? clock : null;

    const active = runRef.current;
    const phaseNow = active ? buildPhases(active.spec)[active.phaseIndex] : undefined;
    const end = clampEnd(target + shift, phaseNow, clock.wallMs);
    if (end !== target) moveEnd(end);

    const remaining = calculateRemainingMs(end, clock.wallMs);
    if (remaining <= 0) {
      lastTickRef.current = null;
      handlePhaseEnd(end);
      return null;
    }
    showRemaining(remaining);
    tickFinalSeconds(remaining);
    return remaining;
  }, [handlePhaseEnd, moveEnd, showRemaining, tickFinalSeconds]);

  // Wakes once per second, just after the displayed second changes
  useEffect(() => {
    if (status !== 'running' || endTimestampMs === null) return;

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const tick = () => {
      const remaining = syncCountdown();
      if (remaining !== null) timeoutId = setTimeout(tick, msUntilNextSecond(remaining));
    };
    lastClockRef.current = null;
    tick();

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [status, endTimestampMs, syncCountdown]);

  // Foreground / background reconciliation
  useEffect(() => {
    let wasBackground = false;
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      // The clocks drift apart while the phone sleeps, so start comparing afresh
      lastClockRef.current = null;
      if (nextState === 'background') {
        wasBackground = true;
        // Locking the phone or leaving the app silences a finished timer
        acknowledgeCompletion();
      } else if (nextState === 'active') {
        if (wasBackground) activeSinceRef.current = Date.now();
        wasBackground = false;
        dismissDeliveredAlerts();
        syncCountdown();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [acknowledgeCompletion, syncCountdown]);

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

  const applyDuration = useCallback(
    (next: TimerDuration) => {
      configuredDurationRef.current = next;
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

  const adjustField = useCallback(
    (field: DurationField, delta: number) =>
      applyDuration(adjustDurationField(configuredDurationRef.current, field, delta)),
    [applyDuration],
  );

  const applyPresetMinutes = useCallback(
    (minutes: number) => applyDuration(presetMinutesToDuration(minutes)),
    [applyDuration],
  );

  const setConfiguredMs = useCallback(
    (durationMs: number) => applyDuration(msToDuration(durationMs)),
    [applyDuration],
  );

  const startSession = useCallback(
    (spec: SessionSpec): boolean => {
      const totalMs = spec.durationMs;
      if (totalMs <= 0) return false;
      if (canLockApp && statusRef.current === 'running') return false;

      triggerMediumImpact();
      recordStopped();
      acknowledgeCompletion();
      recordRecent(spec);
      updateRun({ spec, phaseIndex: 0 });
      const newSessionId = createId();
      const targetEnd = Date.now() + totalMs;

      sessionIdRef.current = newSessionId;
      completedSessionIdRef.current = null;
      endTimestampRef.current = targetEnd;
      statusRef.current = 'running';

      setEndTimestampMs(targetEnd);
      setRemainingMs(totalMs);
      setStatus('running');

      persistState({
        configuredDuration: configuredDurationRef.current,
        status: 'running',
        endTimestampMs: targetEnd,
        remainingMsOnPause: 0,
        sessionId: newSessionId,
      });

      scheduleRunAlerts(targetEnd);
      return true;
    },
    [
      acknowledgeCompletion,
      persistState,
      recordRecent,
      recordStopped,
      scheduleRunAlerts,
      updateRun,
    ],
  );

  const startTimer = useCallback((): boolean => {
    const totalMs = durationToMs(configuredDurationRef.current);
    if (totalMs <= 0) return false;
    return startSession(makeSpec({ durationMs: totalMs }));
  }, [startSession]);

  const startPaired = useCallback(() => {
    const spec = runRef.current?.spec;
    if (!spec?.pairMs) return;
    startSession(
      makeSpec({
        kind: spec.kind === 'focus' ? 'break' : 'focus',
        durationMs: spec.pairMs,
        pairMs: spec.durationMs,
        sound: spec.sound,
        vibration: spec.vibration,
      }),
    );
  }, [startSession]);

  const pauseTimer = useCallback(() => {
    if (statusRef.current !== 'running' || endTimestampRef.current === null) return;
    triggerLightImpact();

    const exactRemaining = calculateRemainingMs(endTimestampRef.current, Date.now());
    if (exactRemaining <= 0) {
      handlePhaseEnd(endTimestampRef.current);
      return;
    }

    pausedMsRef.current = exactRemaining;
    endTimestampRef.current = null;
    statusRef.current = 'paused';
    setEndTimestampMs(null);
    setRemainingMs(exactRemaining);
    setStatus('paused');

    cancelAlerts();

    persistState({
      configuredDuration: configuredDurationRef.current,
      status: 'paused',
      endTimestampMs: null,
      remainingMsOnPause: exactRemaining,
      sessionId: sessionIdRef.current,
    });
  }, [handlePhaseEnd, persistState]);

  const resumeTimer = useCallback(() => {
    if (statusRef.current !== 'paused') return;
    triggerLightImpact();

    const resumeMs = Math.max(0, pausedMsRef.current);
    if (resumeMs <= 0) {
      handleCompletion(sessionIdRef.current, Date.now());
      return;
    }

    const targetEnd = Date.now() + resumeMs;
    endTimestampRef.current = targetEnd;
    statusRef.current = 'running';
    setEndTimestampMs(targetEnd);
    setStatus('running');

    scheduleRunAlerts(targetEnd);

    persistState({
      configuredDuration: configuredDurationRef.current,
      status: 'running',
      endTimestampMs: targetEnd,
      remainingMsOnPause: 0,
      sessionId: sessionIdRef.current,
    });
  }, [handleCompletion, persistState, scheduleRunAlerts]);

  const resetTimer = useCallback(() => {
    const spec = runRef.current?.spec;
    if (!spec) return;
    triggerMediumImpact();
    recordStopped();
    acknowledgeCompletion();
    cancelAlerts();

    const sessionId = createId();
    sessionIdRef.current = sessionId;
    completedSessionIdRef.current = null;
    endTimestampRef.current = null;
    statusRef.current = 'paused';
    pausedMsRef.current = spec.durationMs;

    updateRun({ spec, phaseIndex: 0 });
    setEndTimestampMs(null);
    setRemainingMs(spec.durationMs);
    setStatus('paused');

    persistState({
      configuredDuration: configuredDurationRef.current,
      status: 'paused',
      endTimestampMs: null,
      remainingMsOnPause: spec.durationMs,
      sessionId,
    });
  }, [acknowledgeCompletion, persistState, recordStopped, updateRun]);

  const restartTimer = useCallback(() => {
    const spec = runRef.current?.spec;
    if (spec) startSession(spec);
  }, [startSession]);

  const returnToSetup = useCallback(() => {
    triggerLightImpact();
    recordStopped();
    acknowledgeCompletion();
    cancelAlerts();

    const duration = configuredDurationRef.current;

    sessionIdRef.current = null;
    completedSessionIdRef.current = null;
    endTimestampRef.current = null;
    statusRef.current = 'idle';

    updateRun(null);
    setEndTimestampMs(null);
    setRemainingMs(durationToMs(duration));
    setStatus('idle');

    persistState({
      configuredDuration: duration,
      status: 'idle',
      endTimestampMs: null,
      remainingMsOnPause: 0,
      sessionId: null,
    });
  }, [acknowledgeCompletion, persistState, recordStopped, updateRun]);

  // Pin the app for as long as the countdown runs, and again whenever it returns to the front
  useEffect(() => {
    if (!isLocked) return;
    const lock = () => {
      // The first start may ask for notification permission; pinning has to wait for that
      void whenAlertsSettled().then(() => {
        if (statusRef.current === 'running') lockApp();
      });
    };
    lock();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') lock();
    });
    return () => {
      subscription.remove();
      unlockApp();
    };
  }, [isLocked]);

  // The one way out of a locked countdown: stop it and close the app
  useEffect(() => {
    if (!isLocked) return;
    return listenForUnlockCode(() => {
      returnToSetup();
      void whenAlertsSettled().then(closeApp);
    });
  }, [isLocked, returnToSetup]);

  const updateSettings = useCallback(
    (patch: Partial<TimerSettings>) => {
      const next: TimerSettings = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);
      void saveSettings(next);

      // Alerts already scheduled carry the old sound and vibration
      const alertsChanged =
        'soundEnabled' in patch || 'soundId' in patch || 'vibrationEnabled' in patch;
      if (alertsChanged && statusRef.current === 'running' && endTimestampRef.current !== null) {
        scheduleRunAlerts(endTimestampRef.current);
      }
    },
    [scheduleRunAlerts],
  );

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

  const phase = useMemo(() => (run ? buildPhases(run.spec)[run.phaseIndex] ?? null : null), [run]);

  const value = useMemo<TimerContextValue>(
    () => ({
      isHydrated,
      configuredDuration,
      status,
      isLocked,
      remainingMs,
      displayDuration,
      settings,
      run,
      phase,
      adjustField,
      applyPresetMinutes,
      setConfiguredMs,
      startTimer,
      startSession,
      startPaired,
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
      isLocked,
      remainingMs,
      displayDuration,
      settings,
      run,
      phase,
      adjustField,
      applyPresetMinutes,
      setConfiguredMs,
      startTimer,
      startSession,
      startPaired,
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
