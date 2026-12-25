import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { DurationPicker } from '../../src/components/DurationPicker';
import {
  Button,
  Choice,
  ConfirmBar,
  EmptyState,
  Screen,
  SectionLabel,
  styles as ui,
} from '../../src/components/ui';
import { COLORS, FONT_FAMILY } from '../../src/constants/theme';
import { createId, useLibrary } from '../../src/context/LibraryContext';
import { useTimer } from '../../src/context/TimerContext';
import { canAddPreset } from '../../src/services/entitlements';
import { triggerSelectionHaptic } from '../../src/services/haptics';
import { previewSound, stopSound } from '../../src/services/sound';
import { type Preset, SOUND_OPTIONS, type SoundId } from '../../src/types/timer';
import { PRESET_ICONS } from '../../src/utils/library';
import { MAX_NAME_LENGTH, sanitizeName } from '../../src/utils/session';
import { durationToMs } from '../../src/utils/time';

const SOUND_CHOICES = [
  { value: 'default', label: 'App default' },
  { value: 'none', label: 'Silent' },
  ...SOUND_OPTIONS.map(({ id, label }) => ({ value: id, label })),
] as const;

const VIBRATION_CHOICES = [
  { value: 'default', label: 'App default' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
] as const;

export default function PresetRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { presets, isReady } = useLibrary();
  const { configuredDuration, isHydrated } = useTimer();
  if (!isReady || !isHydrated) return <View style={ui.screen} />;

  const existing = presets.find((preset) => preset.id === id);
  if (!existing && id !== 'new') {
    return (
      <Screen title="Preset">
        <EmptyState title="Preset not found" body="It may have been deleted." />
      </Screen>
    );
  }
  return (
    <PresetForm
      key={id}
      isNew={!existing}
      initial={
        existing ?? {
          id: createId(),
          name: '',
          durationMs: durationToMs(configuredDuration),
          sound: null,
          vibration: null,
          icon: null,
        }
      }
    />
  );
}

function PresetForm({ initial, isNew }: { initial: Preset; isNew: boolean }) {
  const router = useRouter();
  const { presets, savePreset, copyPreset, deletePreset } = useLibrary();
  const [draft, setDraft] = useState(initial);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const change = (patch: Partial<Preset>) => setDraft((prev) => ({ ...prev, ...patch }));

  useEffect(() => stopSound, []);

  const name = sanitizeName(draft.name);
  const canSave = name !== null && draft.durationMs > 0;

  const save = () => {
    if (!name) return;
    savePreset({ ...draft, name });
    router.back();
  };

  return (
    <Screen title={isNew ? 'New Preset' : 'Edit Preset'}>
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <TextInput
          value={draft.name}
          onChangeText={(value) => change({ name: value })}
          placeholder="Name"
          placeholderTextColor={COLORS.muted}
          maxLength={MAX_NAME_LENGTH}
          autoFocus={isNew}
          returnKeyType="done"
          selectionColor={COLORS.foreground}
          keyboardAppearance="dark"
          accessibilityLabel="Preset name"
          style={styles.input}
        />

        <SectionLabel>Duration</SectionLabel>
        <DurationPicker
          valueMs={draft.durationMs}
          onChange={(durationMs) => change({ durationMs })}
        />

        <SectionLabel>Icon</SectionLabel>
        <View style={styles.icons} accessibilityRole="radiogroup">
          {[null, ...PRESET_ICONS].map((icon) => {
            const selected = draft.icon === icon;
            return (
              <Pressable
                key={icon ?? 'none'}
                onPress={() => {
                  triggerSelectionHaptic();
                  change({ icon });
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={icon ? `Icon: ${icon.replace(/-\d+$|-/g, ' ')}` : 'No icon'}
                style={[styles.icon, selected && styles.iconSelected]}
              >
                <Feather
                  name={icon ?? 'slash'}
                  size={18}
                  color={selected ? COLORS.background : COLORS.muted}
                />
              </Pressable>
            );
          })}
        </View>

        <SectionLabel>Sound</SectionLabel>
        <Choice<SoundId | 'none' | 'default'>
          label="Sound"
          options={SOUND_CHOICES}
          value={draft.sound ?? 'default'}
          onChange={(value) => {
            change({ sound: value === 'default' ? null : value });
            if (value === 'default' || value === 'none') stopSound();
            else void previewSound(value);
          }}
        />

        <SectionLabel>Vibration</SectionLabel>
        <Choice
          label="Vibration"
          options={VIBRATION_CHOICES}
          value={draft.vibration === null ? 'default' : draft.vibration ? 'on' : 'off'}
          onChange={(value) => change({ vibration: value === 'default' ? null : value === 'on' })}
        />

        {isNew ? null : (
          <View style={styles.manage}>
            {canAddPreset(presets.length) ? (
              <Button
                label="Duplicate"
                variant="text"
                onPress={() => {
                  copyPreset(initial.id);
                  router.back();
                }}
              />
            ) : null}
            <Button label="Delete" variant="text" onPress={() => setConfirmDelete(true)} />
          </View>
        )}
      </ScrollView>

      {confirmDelete ? (
        <ConfirmBar
          title="Delete this preset?"
          confirmLabel="Delete"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            deletePreset(initial.id);
            router.back();
          }}
        />
      ) : (
        <View style={ui.footer}>
          <Button label="Save" onPress={save} disabled={!canSave} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    color: COLORS.foreground,
    fontFamily: FONT_FAMILY,
    fontSize: 24,
    fontWeight: '300',
    minHeight: 56,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfacePressed,
  },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.faint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSelected: { backgroundColor: COLORS.foreground, borderColor: COLORS.foreground },
  manage: { flexDirection: 'row', justifyContent: 'center', marginTop: 28 },
});
