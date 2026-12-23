import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { updateQuickAccess } from '../services/quickAccess';
import {
  loadHistory,
  loadPresets,
  loadRecents,
  saveHistory,
  savePresets,
  saveRecents,
} from '../services/storage';
import type { HistoryEntry, Preset, SessionSpec } from '../types/timer';
import {
  addHistoryEntry,
  addRecent,
  duplicatePreset,
  syncRecents,
  upsertPreset,
} from '../utils/library';

interface LibraryData {
  presets: Preset[];
  history: HistoryEntry[];
  recents: SessionSpec[];
}

interface LibraryContextValue extends LibraryData {
  isReady: boolean;
  savePreset: (preset: Preset) => void;
  copyPreset: (id: string) => void;
  deletePreset: (id: string) => void;
  recordHistory: (entry: HistoryEntry) => void;
  deleteHistory: (id: string) => void;
  clearHistory: () => void;
  recordRecent: (spec: SessionSpec) => void;
}

const EMPTY: LibraryData = { presets: [], history: [], recents: [] };
const LibraryContext = createContext<LibraryContextValue | null>(null);

export function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Presets, history and recents. Kept apart from the timer so ticks don't re-render lists. */
export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<LibraryData>(EMPTY);
  const [isReady, setIsReady] = useState(false);
  const dataRef = useRef<LibraryData>(EMPTY);

  useEffect(() => {
    let mounted = true;
    void Promise.all([loadPresets(), loadHistory(), loadRecents()]).then(
      ([presets, history, recents]) => {
        if (!mounted) return;
        dataRef.current = { presets, history, recents };
        setData(dataRef.current);
        setIsReady(true);
      },
    );
    return () => {
      mounted = false;
    };
  }, []);

  /** Applies a change and saves only the lists it touched. */
  const commit = useCallback((patch: Partial<LibraryData>) => {
    dataRef.current = { ...dataRef.current, ...patch };
    setData(dataRef.current);
    if (patch.presets) void savePresets(patch.presets);
    if (patch.history) void saveHistory(patch.history);
    if (patch.recents) void saveRecents(patch.recents);
  }, []);

  const savePreset = useCallback(
    (preset: Preset) => {
      const { presets, recents } = dataRef.current;
      commit({
        presets: upsertPreset(presets, preset),
        recents: syncRecents(recents, preset.id, preset),
      });
    },
    [commit],
  );

  const copyPreset = useCallback(
    (id: string) => commit({ presets: duplicatePreset(dataRef.current.presets, id, createId()) }),
    [commit],
  );

  const deletePreset = useCallback(
    (id: string) => {
      const { presets, recents } = dataRef.current;
      commit({
        presets: presets.filter((item) => item.id !== id),
        recents: syncRecents(recents, id, null),
      });
    },
    [commit],
  );

  const recordHistory = useCallback(
    (entry: HistoryEntry) => commit({ history: addHistoryEntry(dataRef.current.history, entry) }),
    [commit],
  );

  const deleteHistory = useCallback(
    (id: string) =>
      commit({ history: dataRef.current.history.filter((item) => item.id !== id) }),
    [commit],
  );

  const clearHistory = useCallback(() => commit({ history: [] }), [commit]);

  const recordRecent = useCallback(
    (spec: SessionSpec) => commit({ recents: addRecent(dataRef.current.recents, spec) }),
    [commit],
  );

  const { presets, recents } = data;
  useEffect(() => {
    if (isReady) updateQuickAccess(recents[0] ?? null, presets);
  }, [isReady, presets, recents]);

  const value = useMemo<LibraryContextValue>(
    () => ({
      ...data,
      isReady,
      savePreset,
      copyPreset,
      deletePreset,
      recordHistory,
      deleteHistory,
      clearHistory,
      recordRecent,
    }),
    [
      data,
      isReady,
      savePreset,
      copyPreset,
      deletePreset,
      recordHistory,
      deleteHistory,
      clearHistory,
      recordRecent,
    ],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within a LibraryProvider');
  }
  return ctx;
}
