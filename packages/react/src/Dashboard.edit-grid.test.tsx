import { StrictMode, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { defineDataSource, type Dashboard as DashboardJson } from '@tileloom/core';
import { defineWidgetType, type WidgetProps } from './widget-type';

// react-grid-layout's drag-and-resize grid is its own file, downloaded the first time someone
// presses Edit (decision 197). These tests count, hold back or fail that download, which a test
// that shares the module can't do.

/** How many times a tile's contents have been mounted. */
let mounts = 0;
function Note({ data }: WidgetProps) {
  useEffect(() => {
    mounts++;
  }, []);
  const result = data.primary?.[0];
  return result?.shape === 'scalar' ? (
    <button type="button">Value {String(result.data.value)}</button>
  ) : (
    <p>Note text</p>
  );
}
const note = defineWidgetType({
  type: 'note',
  name: 'Note',
  inputs: { primary: { shapes: ['scalar'], required: false } },
  component: Note,
});
const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  layout: {
    lg: [
      { i: 'a', x: 0, y: 0, w: 4, h: 2 },
      { i: 'b', x: 4, y: 0, w: 4, h: 2 },
    ],
  },
  widgets: [
    { id: 'a', type: 'note', title: 'Alpha', queries: [] },
    { id: 'b', type: 'note', title: 'Beta', queries: [{ slot: 'primary', dataSourceId: 'sales' }] },
  ],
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
  const query = vi.fn(async () => ({ value: 7 }));
  const sales = defineDataSource({ id: 'sales', name: 'Sales', returns: 'scalar', query });
  mounts = 0;
  const view = render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[note]}
      dataSources={[sales]}
      onSave={onSave}
      {...props}
    />,
  );
  await screen.findByText('Value 7');
  return { ...view, requested, onSave, query };
}

/**
 * Makes the elements' scroll positions work as a browser's do: setting one to a new value fires
 * `scroll`, and they go back to 0, with no event, when the element leaves the page. jsdom keeps
 * the positions and never fires the event.
 */
function scrollLikeABrowser(elements: Element[]) {
  const positions = new Map<Element, { scrollTop: number; scrollLeft: number }>();
  for (const element of elements) {
    const position = { scrollTop: 0, scrollLeft: 0 };
    positions.set(element, position);
    for (const key of ['scrollTop', 'scrollLeft'] as const) {
      Object.defineProperty(element, key, {
        configurable: true,
        get: () => position[key],
        set: (value: number) => {
          if (value === position[key]) return;
          position[key] = value;
          element.dispatchEvent(new Event('scroll'));
        },
      });
    }
  }
  const removeChild = Node.prototype.removeChild;
  vi.spyOn(Node.prototype, 'removeChild').mockImplementation(function <T extends Node>(
    this: Node,
    child: T,
  ) {
    removeChild.call(this, child);
    for (const [element, position] of positions) {
      if (child.contains(element)) Object.assign(position, { scrollTop: 0, scrollLeft: 0 });
    }
    return child;
  });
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
    await settle();
    expect(requested).not.toHaveBeenCalled();
    expect(container.querySelector('.react-grid-layout')).toBeNull();
    const grid = container.querySelector('.tl-grid')!;
    expect(grid).not.toHaveAttribute('aria-busy');
    // Each tile is drawn into an element of its own, which the CSS grid's cell holds.
    const cells = [...grid.children];
    expect(cells.map((cell) => cell.getAttribute('data-tl-widget'))).toEqual(['a', 'b']);
    for (const cell of cells) {
      expect([...cell.children].map((child) => child.className)).toEqual(['tl:h-full']);
      expect(cell.firstElementChild!.firstElementChild!.tagName).toBe('ARTICLE');
    }
    expect(screen.getByText('Note text')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move Alpha' })).not.toBeInTheDocument();
  });
});

describe('the first Edit', () => {
  it('asks once, shows the tile controls when the grid arrives, and keeps the grid after', async () => {
    const { chunk, arrive } = heldBack();
    const { container, requested, query } = await setup(chunk);
    await settle();
    const articles = screen.getAllByRole('article');
    const seen = mounts;
    fireEvent.click(button('Edit'));
    // The toolbar changes at once, with focus on Cancel; the tiles stay put without controls
    // or the refresh button, and nothing says it's busy.
    expect(button('Save')).toBeInTheDocument();
    expect(button('Cancel')).toHaveFocus();
    await vi.waitFor(() => expect(requested).toHaveBeenCalledTimes(1));
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Move Alpha' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();

    arrive();
    expect(await screen.findByRole('button', { name: 'Move Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Alpha' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();
    expect(container.querySelector('.tl-grid')).toBeNull();
    expect(container.querySelector('.react-grid-layout')).not.toBeNull();
    expect(container.querySelectorAll('.react-resizable-handle')).toHaveLength(2);
    // The tiles were not mounted again: the same elements, now in react-grid-layout's cells, in
    // the same order, and no new request for data.
    expect(screen.getAllByRole('article')).toEqual(articles);
    expect(articles.every((article) => article.closest('.react-grid-item'))).toBe(true);
    expect(mounts).toBe(seen);
    await settle();
    expect(query).toHaveBeenCalledTimes(1);

    // View mode keeps the grid, without controls or handles, and the next Edit is instant.
    fireEvent.click(button('Cancel'));
    expect(button('Edit')).toHaveFocus();
    expect(container.querySelector('.react-grid-layout')).not.toBeNull();
    expect(container.querySelectorAll('.react-resizable-handle')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Move Alpha' })).not.toBeInTheDocument();
    expect(button('Refresh')).toBeInTheDocument();
    fireEvent.click(button('Edit'));
    expect(button('Move Alpha')).toBeInTheDocument();
    await settle();
    expect(requested).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('article')).toEqual(articles);
    expect(mounts).toBe(seen);
  });

  it('keeps a grid that arrives after Cancel for the next Edit, and moves nothing until then', async () => {
    const { chunk, arrive } = heldBack();
    const { container, requested, query } = await setup(chunk);
    await settle();
    const articles = screen.getAllByRole('article');
    const seen = mounts;
    fireEvent.click(button('Edit'));
    fireEvent.click(button('Cancel'));
    // Focus on a control of the widget's own.
    const value = button('Value 7');
    value.focus();

    arrive();
    await settle();
    expect(container.querySelector('.react-grid-layout')).toBeNull();
    expect(container.querySelector('.tl-grid')).not.toBeNull();
    expect(value).toHaveFocus();

    // The next Edit asks for nothing and hands over at once, with the same tiles.
    fireEvent.click(button('Edit'));
    expect(container.querySelector('.react-grid-layout')).not.toBeNull();
    expect(button('Move Alpha')).toBeInTheDocument();
    await settle();
    expect(requested).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('article')).toEqual(articles);
    expect(mounts).toBe(seen);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('puts focus back on the same element in a tile when the grid takes over', async () => {
    const { chunk, arrive } = heldBack();
    const { container } = await setup(chunk);
    await settle();
    fireEvent.click(button('Edit'));
    const value = button('Value 7');
    value.focus();
    const scrolled = vi.spyOn(HTMLElement.prototype, 'focus');

    arrive();
    await vi.waitFor(() => expect(container.querySelector('.react-grid-layout')).not.toBeNull());
    expect(value).toHaveFocus();
    expect(button('Value 7')).toBe(value);
    // Without scrolling the page to it.
    expect(scrolled).toHaveBeenCalledWith({ preventScroll: true });
  });

  it.each([
    ['in edit mode', false],
    ['at the next Edit, when the grid arrived after Cancel', true],
  ])('keeps where a tile is scrolled to %s', async (_, cancel) => {
    const { chunk, arrive } = heldBack();
    const { container } = await setup(chunk);
    await settle();
    // Each tile's body scrolls, as a list or table widget's own element does.
    const scrollers = screen
      .getAllByRole('article')
      .map((article) => article.querySelector<HTMLElement>('.tl\\:overflow-auto')!);
    scrollLikeABrowser(scrollers);
    scrollers[0]!.scrollTop = 3000;
    scrollers[1]!.scrollLeft = 40;
    const scrolled = vi.fn();
    scrollers[0]!.addEventListener('scroll', scrolled);
    fireEvent.click(button('Edit'));
    if (cancel) fireEvent.click(button('Cancel'));

    arrive();
    if (cancel) {
      await settle();
      fireEvent.click(button('Edit'));
    }
    await vi.waitFor(() => expect(container.querySelector('.react-grid-layout')).not.toBeNull());
    expect(scrollers.map((scroller) => [scroller.scrollTop, scroller.scrollLeft])).toEqual([
      [3000, 0],
      [0, 40],
    ]);
    // A virtualized list draws its rows from the `scroll` event.
    expect(scrolled).toHaveBeenCalled();
  });

  it('drags a tile by its handle, whose events come from a portal', async () => {
    const onChange = vi.fn();
    // jsdom has no layout: react-grid-layout measures a drag from the cell's offset parent.
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
    await setup(() => vi.importActual('./EditGrid'), { onChange, defaultMode: 'edit' });
    const handle = await screen.findByRole('button', { name: 'Move Alpha' });
    // React draws between the browser's events, as it would in a real drag.
    const step = async (event: () => void) => {
      event();
      await settle();
    };
    // A drag that ends where it started changes nothing.
    await step(() => fireEvent.mouseDown(handle, { button: 0, clientX: 10, clientY: 10 }));
    await step(() => fireEvent.mouseMove(document, { clientX: 30, clientY: 10 }));
    await step(() => fireEvent.mouseMove(document, { clientX: 10, clientY: 10 }));
    await step(() => fireEvent.mouseUp(document, { clientX: 10, clientY: 10 }));
    expect(onChange).not.toHaveBeenCalled();

    await step(() => fireEvent.mouseDown(handle, { button: 0, clientX: 10, clientY: 10 }));
    expect(document.querySelector('.react-draggable-dragging')).toBe(
      handle.closest('[data-tl-widget]'),
    );
    // Two thirds of the 1280px grid to the right: from column 0 to column 8 of 12.
    await step(() => fireEvent.mouseMove(document, { clientX: 400, clientY: 10 }));
    await step(() => fireEvent.mouseMove(document, { clientX: 865, clientY: 10 }));
    await step(() => fireEvent.mouseUp(document, { clientX: 865, clientY: 10 }));
    expect(onChange).toHaveBeenCalledTimes(1);
    const moved = onChange.mock.lastCall![0] as DashboardJson;
    expect(moved.layout.lg.find((item) => item.i === 'a')).toMatchObject({ x: 8, y: 0 });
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

describe('focus in the toolbar', () => {
  it('moves nothing on mount, in edit mode too', async () => {
    await setup(() => vi.importActual('./EditGrid'), { defaultMode: 'edit' });
    await screen.findByRole('button', { name: 'Move Alpha' });
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('moves nothing on mount in StrictMode, which mounts everything twice', async () => {
    // On React 19. tests/ssr-smoke.mjs checks the same on React 18, which also runs the effect
    // cleanups between the two mounts.
    vi.resetModules();
    vi.doUnmock('./EditGrid');
    const { Dashboard } = await import('./Dashboard');
    for (const defaultMode of ['view', 'edit'] as const) {
      const { unmount } = render(
        <StrictMode>
          <Dashboard
            dashboard={dashboard}
            widgetTypes={[note]}
            dataSources={[]}
            defaultMode={defaultMode}
          />
        </StrictMode>,
      );
      await settle();
      expect(document.activeElement).toBe(document.body);
      unmount();
    }
  });

  it('goes to Edit after a successful Save, and stays on Save after a failed one', async () => {
    const { onSave } = await setup(() => vi.importActual('./EditGrid'));
    fireEvent.click(button('Edit'));
    await screen.findByRole('button', { name: 'Move Alpha' });
    onSave.mockRejectedValueOnce(new Error('server'));
    button('Save').focus();
    fireEvent.click(button('Save'));
    await screen.findByRole('alert');
    expect(button('Save')).toHaveFocus();
    fireEvent.click(button('Save'));
    await vi.waitFor(() => expect(button('Edit')).toHaveFocus());
  });

  it('leaves focus where it is when it is not on <body>', async () => {
    const outside = document.body.appendChild(document.createElement('input'));
    try {
      const { rerender } = await setup(() => vi.importActual('./EditGrid'), { mode: 'view' });
      const { Dashboard } = await import('./Dashboard');
      outside.focus();
      // The host switches the mode with a control of its own.
      rerender(
        <Dashboard dashboard={dashboard} widgetTypes={[note]} dataSources={[]} mode="edit" />,
      );
      await screen.findByRole('button', { name: 'Move Alpha' });
      await settle();
      expect(outside).toHaveFocus();
    } finally {
      outside.remove();
    }
  });
});

describe('a widget added before the grid arrives', () => {
  it('gets focus on its move handle once the grid is there', async () => {
    const { chunk, arrive } = heldBack();
    const empty = { ...dashboard, layout: { lg: [] }, widgets: [] };
    vi.resetModules();
    vi.doMock('./EditGrid', chunk);
    const { Dashboard } = await import('./Dashboard');
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280);
    render(<Dashboard dashboard={empty} widgetTypes={[note]} dataSources={[]} />);
    fireEvent.click(button('Edit'));
    fireEvent.click(button('Add widget'));
    const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
    fireEvent.click(within(dialog).getByRole('radio', { name: /Note/ }));
    // Through the data and options steps, which need nothing for this widget.
    while (!within(dialog).queryByRole('button', { name: 'Add' })) {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
      await settle();
    }
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    await screen.findByRole('article');
    // More frames than the dashboard would look for a handle that isn't coming yet.
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));

    arrive();
    const handle = await screen.findByRole('button', { name: 'Move Note' });
    await vi.waitFor(() => expect(handle).toHaveFocus());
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
      expect(container.querySelector('[aria-busy="true"]')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Move Alpha' })).not.toBeInTheDocument();
      // No refresh button in edit mode, with or without the grid.
      expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();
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

  it('keeps Try again, and focus on it, while it asks again', async () => {
    const attempts: (() => void)[] = [];
    const { container, requested } = await setup(
      () =>
        new Promise((_, reject) => {
          attempts.push(() => reject(new Error('offline')));
        }),
    );
    await settle();
    fireEvent.click(button('Edit'));
    await vi.waitFor(() => expect(attempts).toHaveLength(1));
    act(() => attempts[0]!());
    const retry = await screen.findByRole('button', { name: 'Try again' });
    retry.focus();
    expect(retry).not.toHaveAttribute('aria-disabled');

    fireEvent.click(retry);
    await vi.waitFor(() => expect(attempts).toHaveLength(2));
    // Still there while the download is on its way, with focus, and pressing it does nothing.
    expect(button('Try again')).toBe(retry);
    expect(retry).toHaveAttribute('aria-disabled', 'true');
    expect(retry).toHaveFocus();
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // The message it was described by is gone, and so is the reference to it.
    expect(retry).not.toHaveAttribute('aria-describedby');
    fireEvent.click(retry);
    await settle();
    expect(requested).toHaveBeenCalledTimes(2);

    // Still offline: the message comes back, and focus is still on the button.
    act(() => attempts[1]!());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't load moving and resizing.",
    );
    expect(button('Try again')).toBe(retry);
    expect(retry).not.toHaveAttribute('aria-disabled');
    expect(retry).toHaveAccessibleDescription(
      "Couldn't load moving and resizing. Check your connection and try again.",
    );
    expect(retry).toHaveFocus();
  });

  it('moves focus from Try again to the first move handle when the grid arrives', async () => {
    const { chunk, arrive } = heldBack();
    let attempt = 0;
    await setup(() => (++attempt === 1 ? Promise.reject(new Error('offline')) : chunk()));
    await settle();
    fireEvent.click(button('Edit'));
    const retry = await screen.findByRole('button', { name: 'Try again' });
    retry.focus();
    fireEvent.click(retry);
    await vi.waitFor(() => expect(attempt).toBe(2));

    arrive();
    // Try again goes with the message. Focus would be left on <body>.
    const handle = await screen.findByRole('button', { name: 'Move Alpha' });
    expect(retry).not.toBeInTheDocument();
    expect(handle).toHaveClass('tl-drag-handle');
    expect(handle).toHaveFocus();
  });

  it('leaves focus alone when Try again did not have it as the grid arrives', async () => {
    const { chunk, arrive } = heldBack();
    let attempt = 0;
    await setup(() => (++attempt === 1 ? Promise.reject(new Error('offline')) : chunk()));
    await settle();
    fireEvent.click(button('Edit'));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await vi.waitFor(() => expect(attempt).toBe(2));
    const save = button('Save');
    save.focus();

    arrive();
    await screen.findByRole('button', { name: 'Move Alpha' });
    await settle();
    expect(save).toHaveFocus();
  });

  it('forgets a failure that lands after Cancel, and asks again at the next Edit', async () => {
    const { chunk, fail } = heldBack();
    let attempt = 0;
    // The second download stays on its way.
    const { requested } = await setup(() => (++attempt === 1 ? chunk() : new Promise(() => {})));
    await settle();
    fireEvent.click(button('Edit'));
    await vi.waitFor(() => expect(requested).toHaveBeenCalledTimes(1));
    fireEvent.click(button('Cancel'));
    fail();
    await settle();

    fireEvent.click(button('Edit'));
    await settle();
    expect(requested).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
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
