import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { DurationPicker } from '../src/components/DurationPicker';
import { Button, Choice, Screen, SectionLabel, styles as ui } from '../src/components/ui';
import { useLibrary } from '../src/context/LibraryContext';
import { useTimer } from '../src/context/TimerContext';
import { countCompletedToday } from '../src/utils/library';
import { formatDurationLabel, makeSpec } from '../src/utils/session';
import { MS_PER_MINUTE } from '../src/utils/time';

const minuteOptions = (minutes: number[]) =>
  minutes.map((value) => ({ value: value * MS_PER_MINUTE, label: `${value}m` }));
const FOCUS_OPTIONS = minuteOptions([15, 25, 45, 90]);
const BREAK_OPTIONS = minuteOptions([5, 10, 15]);

export default function FocusScreen() {
  const { isHydrated } = useTimer();
  return isHydrated ? <FocusForm /> : <View style={ui.screen} />;
}

function FocusForm() {
  const router = useRouter();
  const { history, recents } = useLibrary();
  const { startSession } = useTimer();
  const last = recents.find((spec) => spec.kind === 'focus');
  const [durationMs, setDurationMs] = useState(last?.durationMs ?? 25 * MS_PER_MINUTE);
  const [breakMs, setBreakMs] = useState(last?.pairMs ?? 5 * MS_PER_MINUTE);
  const today = countCompletedToday(history, 'focus', new Date());

  return (
    <Screen title="Focus">
      <ScrollView contentContainerStyle={ui.content}>
        <Text style={[ui.rowHint, styles.center]}>
          {today === 0
            ? 'No focus sessions completed today'
            : `${today} focus ${today === 1 ? 'session' : 'sessions'} completed today`}
        </Text>
        <SectionLabel>Focus for</SectionLabel>
        <DurationPicker valueMs={durationMs} onChange={setDurationMs} />
        <View style={styles.quick}>
          <Choice
            label="Focus for"
            options={FOCUS_OPTIONS}
            value={durationMs}
            onChange={setDurationMs}
          />
        </View>
        <SectionLabel>Then offer a break of</SectionLabel>
        <Choice
          label="Break"
          options={BREAK_OPTIONS}
          value={breakMs}
          onChange={setBreakMs}
        />
      </ScrollView>
      <View style={ui.footer}>
        <Button
          label={durationMs > 0 ? `Start ${formatDurationLabel(durationMs)}` : 'Start'}
          disabled={durationMs <= 0}
          onPress={() => {
            const spec = makeSpec({ kind: 'focus', durationMs, pairMs: breakMs });
            if (startSession(spec)) router.replace('/countdown');
          }}
        />
        <Button
          label="Focus history"
          variant="text"
          onPress={() => router.push({ pathname: '/history', params: { filter: 'focus' } })}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  quick: { marginTop: 16, alignItems: 'center' },
});
