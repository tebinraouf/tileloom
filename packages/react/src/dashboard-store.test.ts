import { createDashboard } from '@tileloom/core';
import { describe, expect, it } from 'vitest';
import { createDashboardStore, HISTORY_LIMIT } from './dashboard-store';

const named = (title: string) => createDashboard(title);

describe('createDashboardStore', () => {
  it('starts with no draft and the given mode and filters', () => {
    const store = createDashboardStore('edit', { region: 'north' });
    expect(store.state).toMatchObject({ mode: 'edit', draft: null, filters: { region: 'north' } });
  });

  it('undoes and redoes edits, back to the saved dashboard', () => {
    const store = createDashboardStore('edit', {});
    const a = named('A');
    const b = named('B');
    store.actions.edit(a);
    store.actions.edit(b);
    expect(store.actions.step('undo')).toBe(a);
    expect(store.actions.step('undo')).toBeNull();
    expect(store.actions.step('undo')).toBeUndefined();
    expect(store.actions.step('redo')).toBe(a);
    expect(store.actions.step('redo')).toBe(b);
    expect(store.actions.step('redo')).toBeUndefined();
  });

  it('drops redo history on a new edit and keeps at most HISTORY_LIMIT undo steps', () => {
    const store = createDashboardStore('edit', {});
    store.actions.edit(named('A'));
    store.actions.step('undo');
    store.actions.edit(named('B'));
    expect(store.state.future).toEqual([]);
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) store.actions.edit(named(String(i)));
    expect(store.state.past).toHaveLength(HISTORY_LIMIT);
  });

  it('clears a save error on the next edit, and stopEditing keeps the filters', () => {
    const store = createDashboardStore('edit', { region: 'north' });
    store.actions.edit(named('A'));
    store.actions.saveStarted();
    store.actions.saveFailed();
    expect(store.state).toMatchObject({ saving: false, saveError: true });
    store.actions.edit(named('B'));
    expect(store.state.saveError).toBe(false);
    store.actions.stopEditing();
    expect(store.state).toMatchObject({ draft: null, past: [], filters: { region: 'north' } });
  });
});
