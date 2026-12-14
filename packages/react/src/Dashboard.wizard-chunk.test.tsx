import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { defineWidgetType } from './widget-type';

// Moving a tile with the keyboard uses code that downloads with the wizard (decision 14). These
// tests hold that download back, or fail it, which a test that shares the module can't do.

const note = defineWidgetType({ type: 'note', name: 'Note', inputs: {}, component: () => null });
const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  layout: { lg: [{ i: 'a', x: 0, y: 0, w: 4, h: 2 }] },
  widgets: [{ id: 'a', type: 'note', title: 'Alpha', queries: [] }],
};

/** Renders a dashboard in edit mode whose wizard chunk is whatever `chunk` resolves to. */
async function setup(chunk: () => Promise<unknown>) {
  vi.resetModules();
  vi.doMock('./wizard/AddWidgetDialog', chunk);
  const { Dashboard } = await import('./Dashboard');
  const onChange = vi.fn();
  const spy = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280);
  const view = render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[note]}
      dataSources={[]}
      defaultMode="edit"
      onChange={onChange}
    />,
  );
  const live = () => view.container.querySelector('[aria-live="polite"]')!;
  // The handle comes with react-grid-layout's grid, a moment after the first render (decision 197).
  const handle = await screen.findByRole('button', { name: 'Move Alpha' });
  return { onChange, live, handle, spy };
}

/** A wizard chunk that stays on its way until `arrive` is called. */
function heldBack() {
  let arrive!: () => void;
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  const chunk = async () => {
    await arrived;
    return vi.importActual('./wizard/AddWidgetDialog');
  };
  return { chunk, arrive };
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

/** The column of tile `a` in each draft `onChange` was given, in order. */
const columns = (onChange: ReturnType<typeof vi.fn>) =>
  onChange.mock.calls.map(([draft]) => (draft as DashboardJson).layout.lg[0]!.x);

afterEach(() => {
  vi.doUnmock('./wizard/AddWidgetDialog');
  vi.restoreAllMocks();
});

describe('moving a tile with the keyboard', () => {
  it('applies a key pressed before its code has arrived, once it has', async () => {
    const { chunk, arrive } = heldBack();
    const { onChange, live, handle } = await setup(chunk);
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    await settle();
    expect(onChange).not.toHaveBeenCalled();
    expect(live()).toHaveTextContent('');

    arrive();
    expect(await screen.findByText('Moved Alpha to column 2, row 1')).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.lastCall![0].layout.lg[0]).toMatchObject({ i: 'a', x: 1, y: 0 });
  });

  it('moves one cell for each of several keys pressed before its code has arrived', async () => {
    const { chunk, arrive } = heldBack();
    const { onChange, handle } = await setup(chunk);
    for (let press = 0; press < 3; press++) fireEvent.keyDown(handle, { key: 'ArrowRight' });
    await settle();
    expect(onChange).not.toHaveBeenCalled();

    arrive();
    expect(await screen.findByText('Moved Alpha to column 4, row 1')).toBeInTheDocument();
    expect(columns(onChange)).toEqual([1, 2, 3]);
  });

  it('moves one cell for each quick key press once its code is there, each its own undo step', async () => {
    const { onChange, handle } = await setup(() => vi.importActual('./wizard/AddWidgetDialog'));
    await settle();
    // Nothing is awaited between the presses, as when a key is held down.
    for (let press = 0; press < 6; press++) fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(columns(onChange)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(screen.getByText('Moved Alpha to column 7, row 1')).toBeInTheDocument();

    const undo = screen.getByRole('button', { name: 'Undo' });
    for (let press = 0; press < 6; press++) {
      expect(undo).toBeEnabled();
      fireEvent.click(undo);
    }
    expect(undo).toBeDisabled();
    expect(columns(onChange).slice(6)).toEqual([5, 4, 3, 2, 1, 0]);
  });

  it('drops a key press when editing is cancelled before its code arrives', async () => {
    const { chunk, arrive } = heldBack();
    const { onChange, live, handle } = await setup(chunk);
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    arrive();
    await settle();
    expect(onChange).not.toHaveBeenCalled();
    expect(live()).toHaveTextContent('');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await settle();
    expect(onChange).not.toHaveBeenCalled();
    expect(live()).toHaveTextContent('');
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });

  it("does nothing, and throws nothing, when its code can't be downloaded", async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const { onChange, live, handle } = await setup(() => Promise.reject(new Error('offline')));
      fireEvent.keyDown(handle, { key: 'ArrowRight' });
      fireEvent.keyDown(handle, { key: 'ArrowDown', shiftKey: true });
      await settle();
      expect(onChange).not.toHaveBeenCalled();
      expect(live()).toHaveTextContent('');
      expect(handle).toBeInTheDocument();
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});
