import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { defineWidgetType } from './widget-type';

// react-grid-layout's drag-and-resize grid is its own file, downloaded the first time someone
// presses Edit (decision 197). These tests count, hold back or fail that download, which a test
// that shares the module can't do.

const note = defineWidgetType({
  type: 'note',
  name: 'Note',
  inputs: {},
  component: () => <p>Note text</p>,
});
const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  layout: { lg: [{ i: 'a', x: 0, y: 0, w: 4, h: 2 }] },
  widgets: [{ id: 'a', type: 'note', title: 'Alpha', queries: [] }],
};

/** A grid file that stays on its way until `arrive` is called, or fails with `fail`. */
function heldBack() {
  let arrive!: () => void;
  let fail!: () => void;
  const arrived = new Promise<void>((resolve, reject) => {
    arrive = resolve;
    fail = () => reject(new Error('offline'));
  });
  return {
    chunk: async () => {
      await arrived;
      return vi.importActual('./EditGrid');
    },
    arrive,
    fail,
  };
}

/** Renders the dashboard with the grid file given by `chunk`, counting each request for it. */
async function setup(chunk: () => Promise<unknown>, props: Record<string, unknown> = {}) {
  vi.resetModules();
  const requested = vi.fn();
  vi.doMock('./EditGrid', () => {
    requested();
    return chunk();
  });
  const { Dashboard } = await import('./Dashboard');
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280);
  const onSave = vi.fn();
  const view = render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[note]}
      dataSources={[]}
      onSave={onSave}
      {...props}
    />,
  );
  return { ...view, requested, onSave };
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
const button = (name: string) => screen.getByRole('button', { name });

afterEach(() => {
  vi.doUnmock('./EditGrid');
  vi.restoreAllMocks();
});

describe('a dashboard nobody edits', () => {
  it('never asks for the grid, and keeps its tiles in the CSS grid', async () => {
    const { container, requested } = await setup(() => vi.importActual('./EditGrid'));
    const article = container.querySelector('[data-tl-widget="a"] > article');
    await settle();
    expect(requested).not.toHaveBeenCalled();
    expect(container.querySelector('.react-grid-layout')).toBeNull();
    const grid = container.querySelector('.tl-grid')!;
    expect(grid).not.toHaveAttribute('aria-busy');
    // The same tile, never mounted again, now that the width is known.
    expect(container.querySelector('[data-tl-widget="a"] > article')).toBe(article);
    expect(screen.getByText('Note text')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move Alpha' })).not.toBeInTheDocument();
  });
});

describe('the first Edit', () => {
  it('asks once, shows the tile controls when the grid arrives, and keeps the grid after', async () => {
    const { chunk, arrive } = heldBack();
    const { container, requested } = await setup(chunk);
    await settle();
    fireEvent.click(button('Edit'));
    // The toolbar changes at once; the tiles stay put without controls, and the grid says it's busy.
    expect(button('Save')).toBeInTheDocument();
    await vi.waitFor(() => expect(requested).toHaveBeenCalledTimes(1));
    expect(container.querySelector('.tl-grid')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('button', { name: 'Move Alpha' })).not.toBeInTheDocument();

    arrive();
    expect(await screen.findByRole('button', { name: 'Move Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Alpha' })).toBeInTheDocument();
    expect(container.querySelector('.tl-grid')).toBeNull();
    expect(container.querySelector('.react-grid-layout')).not.toBeNull();
    expect(container.querySelectorAll('.react-resizable-handle')).toHaveLength(1);

    // View mode keeps the grid, without controls or handles, and the next Edit is instant.
    fireEvent.click(button('Cancel'));
    expect(container.querySelector('.react-grid-layout')).not.toBeNull();
    expect(container.querySelectorAll('.react-resizable-handle')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Move Alpha' })).not.toBeInTheDocument();
    fireEvent.click(button('Edit'));
    expect(button('Move Alpha')).toBeInTheDocument();
    await settle();
    expect(requested).toHaveBeenCalledTimes(1);
  });

  it('keeps the toolbar working while the grid is on its way', async () => {
    const { chunk } = heldBack();
    const { onSave } = await setup(chunk);
    await settle();
    fireEvent.click(button('Edit'));
    fireEvent.click(button('Add widget'));
    const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(button('Save'));
    await settle();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(button('Edit')).toBeInTheDocument();
  });
});

describe('a grid download that fails', () => {
  it('says so in the toolbar with Try again, which asks again, and throws nothing', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      let attempt = 0;
      const { container, requested, onSave } = await setup(() =>
        ++attempt === 1 ? Promise.reject(new Error('offline')) : vi.importActual('./EditGrid'),
      );
      await settle();
      fireEvent.click(button('Edit'));
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        "Couldn't load moving and resizing. Check your connection and try again.",
      );
      const retry = button('Try again');
      expect(retry).toHaveAccessibleDescription(alert.textContent!);
      // Focus stays where it was.
      expect(retry).not.toHaveFocus();
      expect(container.querySelector('.tl-grid')).not.toHaveAttribute('aria-busy');
      expect(screen.queryByRole('button', { name: 'Move Alpha' })).not.toBeInTheDocument();
      // The rest of the toolbar works.
      expect(button('Undo')).toBeDisabled();
      expect(button('Add widget')).toBeEnabled();

      fireEvent.click(retry);
      expect(await screen.findByRole('button', { name: 'Move Alpha' })).toBeInTheDocument();
      expect(requested).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();

      fireEvent.click(button('Save'));
      await settle();
      expect(onSave).toHaveBeenCalledTimes(1);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('asks again at the next Edit, and puts a failed save first', async () => {
    const { requested, onSave } = await setup(() => Promise.reject(new Error('offline')), {
      labels: { editLayoutFailed: 'No moving today.' },
    });
    onSave.mockRejectedValue(new Error('server'));
    await settle();
    fireEvent.click(button('Edit'));
    expect(await screen.findByRole('alert')).toHaveTextContent('No moving today.');
    fireEvent.click(button('Cancel'));
    fireEvent.click(button('Edit'));
    await settle();
    expect(requested).toHaveBeenCalledTimes(2);

    fireEvent.click(button('Save'));
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Couldn't save. Your changes are still here, so you can try again.",
    );
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});
