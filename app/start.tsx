import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { styles as ui } from '../src/components/ui';
import { useLibrary } from '../src/context/LibraryContext';
import { useTimer } from '../src/context/TimerContext';
import { presetToSpec } from '../src/utils/library';

/**
 * Entry point for app shortcuts and the widget:
 *   /start?last=1       the last-used timer (or the setup duration if there is none)
 *   /start?preset=<id>  a saved preset
 * A countdown already in progress is shown, never replaced.
 */
export default function StartScreen() {
  const router = useRouter();
  const { preset: presetId, last } = useLocalSearchParams<{ preset?: string; last?: string }>();
  const { presets, recents } = useLibrary();
  const { isHydrated, status, startSession, startTimer } = useTimer();
  const handledRef = useRef(false);

  useEffect(() => {
    if (!isHydrated || handledRef.current) return;
    handledRef.current = true;

    const inProgress = status === 'running' || status === 'paused';
    const preset = presets.find((item) => item.id === presetId);
    let started = inProgress;
    if (!inProgress && preset) started = startSession(presetToSpec(preset));
    else if (!inProgress && last) started = recents[0] ? startSession(recents[0]) : startTimer();

    router.dismissTo(started ? '/countdown' : '/');
  }, [isHydrated, last, presetId, presets, recents, router, startSession, startTimer, status]);

  return <View style={ui.screen} />;
}
