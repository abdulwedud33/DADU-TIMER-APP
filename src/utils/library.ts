import type { HistoryEntry, Preset, PresetIcon, SessionSpec } from '../types/timer';
import { makeSpec, sanitizeDurationMs, sanitizeName, sanitizeSoundId, sanitizeSpec } from './session.ts';
import { MS_PER_MINUTE } from './time.ts';

export const MAX_HISTORY = 200;
export const MAX_RECENTS = 4;

export const PRESET_ICONS: readonly PresetIcon[] = [
  'clock',
  'target',
  'zap',
  'coffee',
  'moon',
  'book-open',
  'activity',
  'wind',
  'thermometer',
  'edit-3',
  'music',
  'sun',
];

const starter = (id: string, name: string, minutes: number, icon: PresetIcon): Preset => ({
  id: `starter-${id}`,
  name,
  durationMs: minutes * MS_PER_MINUTE,
  sound: null,
  vibration: null,
  icon,
});

/** Shown until the user first changes their presets. All can be edited or deleted. */
export const STARTER_PRESETS: readonly Preset[] = [
  starter('deep-work', 'Deep Work', 50, 'target'),
  starter('pomodoro', 'Pomodoro', 25, 'clock'),
  starter('short-break', 'Short Break', 5, 'coffee'),
  starter('long-break', 'Long Break', 15, 'moon'),
  starter('reading', 'Reading', 30, 'book-open'),
  starter('workout', 'Workout', 45, 'activity'),
  starter('meditation', 'Meditation', 10, 'wind'),
  starter('cooking', 'Cooking', 20, 'thermometer'),
];

export function presetToSpec(preset: Preset): SessionSpec {
  return makeSpec({
    name: preset.name,
    durationMs: preset.durationMs,
    sound: preset.sound,
    vibration: preset.vibration,
    presetId: preset.id,
  });
}

export function upsertPreset(presets: readonly Preset[], preset: Preset): Preset[] {
  return presets.some((item) => item.id === preset.id)
    ? presets.map((item) => (item.id === preset.id ? preset : item))
    : [...presets, preset];
}

/** Inserts a copy straight after the original. */
export function duplicatePreset(
  presets: readonly Preset[],
  id: string,
  newId: string,
): Preset[] {
  return presets.flatMap((item) =>
    item.id === id
      ? [item, { ...item, id: newId, name: sanitizeName(`${item.name.slice(0, 27)} copy`) ?? item.name }]
      : [item],
  );
}

export function addHistoryEntry(
  history: readonly HistoryEntry[],
  entry: HistoryEntry,
): HistoryEntry[] {
  if (history.some((item) => item.id === entry.id)) return [...history];
  return [entry, ...history]
    .sort((a, b) => b.finishedAtMs - a.finishedAtMs)
    .slice(0, MAX_HISTORY);
}

function recentKey(spec: SessionSpec): string {
  if (spec.presetId) return `preset:${spec.presetId}`;
  return [spec.kind, spec.name, spec.durationMs, spec.repeat?.count, spec.repeat?.breakMs].join('|');
}

export function addRecent(recents: readonly SessionSpec[], spec: SessionSpec): SessionSpec[] {
  // A break is a follow-up, not something to start from the home screen
  if (spec.kind === 'break') return [...recents];
  const key = recentKey(spec);
  return [spec, ...recents.filter((item) => recentKey(item) !== key)].slice(0, MAX_RECENTS);
}

/** Keeps recents in step when the preset behind them is edited (or deleted: null). */
export function syncRecents(
  recents: readonly SessionSpec[],
  presetId: string,
  preset: Preset | null,
): SessionSpec[] {
  return recents.flatMap((item) => {
    if (item.presetId !== presetId) return [item];
    return preset ? [presetToSpec(preset)] : [];
  });
}

export function countCompletedToday(
  history: readonly HistoryEntry[],
  kind: SessionSpec['kind'],
  now: Date,
): number {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return history.filter(
    (item) => item.spec.kind === kind && item.status === 'completed' && item.finishedAtMs >= start,
  ).length;
}

// ── Validation of data read back from storage ──────────────────────────────

function sanitizeList<T>(value: unknown, parse: (item: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    const parsed =
      typeof item === 'object' && item !== null ? parse(item as Record<string, unknown>) : null;
    return parsed ? [parsed] : [];
  });
}

export function sanitizePresets(value: unknown): Preset[] {
  return sanitizeList(value, (item) => {
    const name = sanitizeName(item.name);
    const durationMs = sanitizeDurationMs(item.durationMs);
    if (typeof item.id !== 'string' || !name || durationMs === null) return null;
    return {
      id: item.id,
      name,
      durationMs,
      sound: item.sound === 'none' ? 'none' : sanitizeSoundId(item.sound),
      vibration: typeof item.vibration === 'boolean' ? item.vibration : null,
      icon: PRESET_ICONS.find((icon) => icon === item.icon) ?? null,
    };
  });
}

export function sanitizeHistory(value: unknown): HistoryEntry[] {
  return sanitizeList<HistoryEntry>(value, (item) => {
    const spec = sanitizeSpec(item.spec);
    if (!spec || typeof item.id !== 'string') return null;
    if (typeof item.actualMs !== 'number' || typeof item.finishedAtMs !== 'number') return null;
    return {
      id: item.id,
      spec,
      actualMs: Math.max(0, item.actualMs),
      finishedAtMs: item.finishedAtMs,
      status: item.status === 'stopped' ? 'stopped' : 'completed',
    };
  }).slice(0, MAX_HISTORY);
}

export function sanitizeRecents(value: unknown): SessionSpec[] {
  return sanitizeList(value, sanitizeSpec).slice(0, MAX_RECENTS);
}
