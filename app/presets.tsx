import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { EmptyState, IconButton, Screen, styles as ui } from '../src/components/ui';
import { COLORS } from '../src/constants/theme';
import { useLibrary } from '../src/context/LibraryContext';
import { useTimer } from '../src/context/TimerContext';
import { canAddPreset } from '../src/services/entitlements';
import { presetToSpec } from '../src/utils/library';
import { formatDurationLabel } from '../src/utils/session';

export default function PresetsScreen() {
  const router = useRouter();
  const { presets, isReady } = useLibrary();
  const { startSession } = useTimer();

  return (
    <Screen
      title="Presets"
      action={
        canAddPreset(presets.length) ? (
          <IconButton
            icon="plus"
            size={22}
            color={COLORS.foreground}
            label="New preset"
            onPress={() => router.push('/preset/new')}
          />
        ) : null
      }
    >
      <FlatList
        data={presets}
        keyExtractor={(preset) => preset.id}
        contentContainerStyle={ui.content}
        ListEmptyComponent={
          isReady ? (
            <EmptyState title="No presets yet" body="Tap + to save a timer you use often." />
          ) : undefined
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable
              onPress={() => {
                if (startSession(presetToSpec(item))) router.replace('/countdown');
              }}
              accessibilityRole="button"
              accessibilityLabel={`Start ${item.name}, ${formatDurationLabel(item.durationMs)}`}
              style={({ pressed }) => [styles.start, pressed && ui.pressed]}
            >
              <View style={styles.icon}>
                {item.icon ? (
                  <Feather name={item.icon} size={18} color={COLORS.foreground} />
                ) : null}
              </View>
              <View style={ui.rowText}>
                <Text style={ui.rowLabel} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={ui.rowHint}>{formatDurationLabel(item.durationMs)}</Text>
              </View>
            </Pressable>
            <IconButton
              icon="more-horizontal"
              label={`Edit ${item.name}`}
              onPress={() => router.push({ pathname: '/preset/[id]', params: { id: item.id } })}
            />
          </View>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginHorizontal: -8 },
  start: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    paddingHorizontal: 8,
    borderRadius: 14,
    gap: 14,
  },
  icon: { width: 24, alignItems: 'center' },
});
