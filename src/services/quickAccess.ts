import * as QuickActions from 'expo-quick-actions';
import { Platform } from 'react-native';
import type { Preset, SessionSpec } from '../types/timer';
import { sessionDetail, sessionLabel } from '../utils/session';
import { updateLastTimerWidget } from './widget';

/** Launchers show about four entries; one is the last-used timer. */
const MAX_PRESET_SHORTCUTS = 3;

/** Refreshes the app-icon shortcuts and the home-screen widget. */
export function updateQuickAccess(last: SessionSpec | null, presets: readonly Preset[]): void {
  if (Platform.OS === 'web') return;

  const items: QuickActions.Action[] = presets
    .filter((preset) => preset.id !== last?.presetId)
    .slice(0, MAX_PRESET_SHORTCUTS)
    .map((preset) => ({
      id: `preset-${preset.id}`,
      title: preset.name,
      params: { href: `/start?preset=${encodeURIComponent(preset.id)}` },
    }));
  if (last) {
    const label = sessionLabel(last);
    const detail = sessionDetail(last);
    items.unshift({
      id: 'last',
      title: label === detail ? `Last: ${label}` : `${label}, ${detail}`,
      params: { href: '/start?last=1' },
    });
  }

  // Does nothing where shortcuts aren't available, such as Expo Go
  void QuickActions.setItems(items).catch(() => {});
  if (last) updateLastTimerWidget(last);
}

let handledInitial = false;

/** Calls back with the route of any shortcut used to open the app. */
export function listenForShortcuts(onOpen: (href: string) => void): () => void {
  const open = (action: QuickActions.Action | undefined) => {
    const href = action?.params?.href;
    if (typeof href === 'string') onOpen(href);
  };
  if (!handledInitial) {
    handledInitial = true;
    open(QuickActions.initial);
  }
  const subscription = QuickActions.addListener(open);
  return () => subscription?.remove();
}
