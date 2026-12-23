import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { DurationPicker } from '../src/components/DurationPicker';
import { Button, Screen, SectionLabel, StepperRow, styles as ui } from '../src/components/ui';
import { useLibrary } from '../src/context/LibraryContext';
import { useTimer } from '../src/context/TimerContext';
import {
  formatDurationLabel,
  makeSpec,
  MAX_REPEATS,
  MIN_REPEATS,
  totalSessionMs,
} from '../src/utils/session';
import { durationToMs } from '../src/utils/time';

const BREAK_SECONDS = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600, 900, 1200, 1800];

export default function RepeatScreen() {
  const { isHydrated } = useTimer();
  return isHydrated ? <RepeatForm /> : <View style={ui.screen} />;
}

function RepeatForm() {
  const router = useRouter();
  const { configuredDuration, startSession } = useTimer();
  const { recents } = useLibrary();
  // Pick up where the last repeat timer left off
  const last = recents.find((spec) => spec.repeat)?.repeat;
  const [durationMs, setDurationMs] = useState(() => durationToMs(configuredDuration));
  const [count, setCount] = useState(last?.count ?? 4);
  const [breakIndex, setBreakIndex] = useState(() =>
    Math.max(0, BREAK_SECONDS.indexOf((last?.breakMs ?? 0) / 1000)),
  );
  const breakMs = BREAK_SECONDS[breakIndex] * 1000;
  const spec = makeSpec({ durationMs, repeat: { count, breakMs } });

  return (
    <Screen title="Repeat">
      <ScrollView contentContainerStyle={ui.content}>
        <SectionLabel>Each countdown</SectionLabel>
        <DurationPicker valueMs={durationMs} onChange={setDurationMs} />
        <SectionLabel>Sequence</SectionLabel>
        <StepperRow
          label="Repetitions"
          valueLabel={String(count)}
          onStep={(delta) => setCount((prev) => prev + delta)}
          canStep={(delta) => count + delta >= MIN_REPEATS && count + delta <= MAX_REPEATS}
        />
        <View style={ui.divider} />
        <StepperRow
          label="Break between"
          valueLabel={breakMs ? formatDurationLabel(breakMs) : 'None'}
          onStep={(delta) => setBreakIndex((prev) => prev + delta)}
          canStep={(delta) => BREAK_SECONDS[breakIndex + delta] !== undefined}
        />
      </ScrollView>
      <View style={ui.footer}>
        <Text style={[ui.rowHint, { textAlign: 'center' }]}>
          {durationMs > 0
            ? `${formatDurationLabel(totalSessionMs(spec))} in total`
            : 'Set a duration to start'}
        </Text>
        <Button
          label="Start"
          disabled={durationMs <= 0}
          onPress={() => {
            if (startSession(spec)) router.replace('/countdown');
          }}
        />
      </View>
    </Screen>
  );
}
