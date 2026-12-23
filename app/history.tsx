import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Choice,
  ConfirmBar,
  EmptyState,
  IconButton,
  Screen,
  styles as ui,
} from '../src/components/ui';
import { useLibrary } from '../src/context/LibraryContext';
import { useTimer } from '../src/context/TimerContext';
import type { HistoryEntry } from '../src/types/timer';
import { formatDurationLabel, sessionDetail, sessionLabel } from '../src/utils/session';

type Filter = 'all' | 'focus';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'focus', label: 'Focus' },
] as const;

function formatWhen(timestamp: number): string {
  const date = new Date(timestamp);
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return `Today, ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`;
  const sameYear = date.getFullYear() === today.getFullYear();
  const day = date.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: sameYear ? undefined : 'numeric',
  });
  return `${day}, ${time}`;
}

function describe({ spec, actualMs, status }: HistoryEntry): string {
  const counted = formatDurationLabel(actualMs);
  return status === 'completed'
    ? `Completed · ${spec.repeat ? sessionDetail(spec) : counted}`
    : `Stopped after ${counted}`;
}

export default function HistoryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ filter?: string }>();
  const { history, isReady, deleteHistory, clearHistory } = useLibrary();
  const { startSession } = useTimer();
  const [filter, setFilter] = useState<Filter>(params.filter === 'focus' ? 'focus' : 'all');
  const [confirmClear, setConfirmClear] = useState(false);

  const entries = useMemo(
    () => (filter === 'all' ? history : history.filter((item) => item.spec.kind === filter)),
    [filter, history],
  );

  return (
    <Screen
      title="History"
      action={
        history.length > 0 ? (
          <IconButton
            icon="trash-2"
            size={18}
            label="Clear all history"
            onPress={() => setConfirmClear(true)}
          />
        ) : null
      }
    >
      <View style={styles.filters}>
        <Choice label="Show" options={FILTERS} value={filter} onChange={setFilter} />
      </View>
      <FlatList
        data={entries}
        keyExtractor={(entry) => entry.id}
        contentContainerStyle={ui.content}
        ListEmptyComponent={
          isReady ? (
            <EmptyState
              title={filter === 'focus' ? 'No focus sessions yet' : 'No sessions yet'}
              body="Timers you finish will show up here. They stay on this device."
            />
          ) : undefined
        }
        renderItem={({ item }) => {
          const label = sessionLabel(item.spec);
          const detail = describe(item);
          const when = formatWhen(item.finishedAtMs);
          return (
            <View style={styles.row}>
              <Pressable
                onPress={() => {
                  if (startSession(item.spec)) router.replace('/countdown');
                }}
                accessibilityRole="button"
                accessibilityLabel={`${label}. ${detail}. ${when}. Tap to start again.`}
                style={({ pressed }) => [styles.entry, pressed && ui.pressed]}
              >
                <Text style={ui.rowLabel} numberOfLines={1}>
                  {label}
                </Text>
                <Text style={ui.rowHint}>{detail}</Text>
                <Text style={ui.rowHint}>{when}</Text>
              </Pressable>
              <IconButton
                icon="x"
                size={18}
                label={`Delete ${label}, ${when}`}
                onPress={() => deleteHistory(item.id)}
              />
            </View>
          );
        }}
      />
      {confirmClear ? (
        <ConfirmBar
          title="Delete all history?"
          confirmLabel="Delete all"
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => {
            clearHistory();
            setConfirmClear(false);
          }}
        />
      ) : entries.length > 0 ? (
        <Text style={[ui.rowHint, styles.hint]}>Tap a session to start it again.</Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { paddingHorizontal: 24, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginHorizontal: -8 },
  entry: { flex: 1, paddingHorizontal: 8, paddingVertical: 12, borderRadius: 14, gap: 2 },
  hint: { textAlign: 'center', paddingVertical: 12 },
});
