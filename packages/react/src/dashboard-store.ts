import { createStore } from '@tanstack/react-store';
import type { Dashboard as DashboardJson } from '@tileloom/core';

export type DashboardMode = 'view' | 'edit';

/** Everything one dashboard keeps between renders that a host may one day read (decision 118). */
export interface DashboardState {
  /** The mode when the host doesn't control it with the `mode` prop. */
  mode: DashboardMode;
  /** The edited dashboard, or `null` while nothing has changed since the last save. */
  draft: DashboardJson | null;
  saving: boolean;
  saveError: boolean;
  /** Earlier drafts, oldest first, for undo. `null` stands for the saved dashboard. */
  past: (DashboardJson | null)[];
  /** Undone drafts, most recently undone last, for redo. */
  future: (DashboardJson | null)[];
  /**
   * What the viewer set in the filter bar. Save and Cancel leave it alone, and it may hold names
   * and values the dashboard doesn't accept: they are checked against the declarations on read.
   */
  filters: Record<string, unknown>;
}

/** Undo goes back this many changes. Older ones are dropped. */
export const HISTORY_LIMIT = 100;

const IDLE_EDITOR = { draft: null, saving: false, saveError: false, past: [], future: [] };

export function createDashboardStore(mode: DashboardMode, filters: Record<string, unknown>) {
  const initial: DashboardState = { mode, filters, ...IDLE_EDITOR };
  return createStore(initial, ({ setState, get }) => ({
    edit(next: DashboardJson) {
      setState((state) => ({
        ...state,
        draft: next,
        saveError: false,
        past: [...state.past, state.draft].slice(-HISTORY_LIMIT),
        future: [],
      }));
    },
    step(direction: 'undo' | 'redo'): DashboardJson | null | undefined {
      // Returns the draft it moved to (`null`: the saved one), or `undefined` if there was none.
      // Said inside the body, where the build drops comments, not above the method.
      const { past, future, draft: shown } = get();
      const from = direction === 'undo' ? past : future;
      if (from.length === 0) return undefined;
      const target = from.at(-1)!;
      setState((state) => ({
        ...state,
        draft: target,
        saveError: false,
        past: direction === 'undo' ? past.slice(0, -1) : [...past, shown],
        future: direction === 'undo' ? [...future, shown] : future.slice(0, -1),
      }));
      return target;
    },
    saveStarted() {
      setState((state) => ({ ...state, saving: true, saveError: false }));
    },
    saveFailed() {
      setState((state) => ({ ...state, saving: false, saveError: true }));
    },
    stopEditing() {
      setState((state) => ({ ...state, ...IDLE_EDITOR }));
    },
    setMode(next: DashboardMode) {
      setState((state) => ({ ...state, mode: next }));
    },
    setFilters(next: Record<string, unknown>) {
      setState((state) => ({ ...state, filters: next }));
    },
  }));
}

export type DashboardStore = ReturnType<typeof createDashboardStore>;
