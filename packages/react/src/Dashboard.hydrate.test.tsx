import { Profiler, type ReactNode } from 'react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { dehydrate, hydrate as fill, QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { Dashboard } from './Dashboard';
import { cases, fixtures, prefetch } from './test/ssr-fixtures';
import { defineWidgetType, type WidgetProps } from './widget-type';

// Hydration is not wrapped in `act`: React then reports every later query update as "not wrapped
// in act" through console.error, which is the channel these tests watch.
const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };

let error: MockInstance;
let warn: MockInstance;
let onRecoverableError: MockInstance;
let root: Root | undefined;
beforeEach(() => {
  env.IS_REACT_ACT_ENVIRONMENT = false;
  error = vi.spyOn(console, 'error').mockImplementation(() => {});
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  onRecoverableError = vi.fn();
});
afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
  delete env.IS_REACT_ACT_ENVIRONMENT;
});

/** A container holding `html` as a browser would have parsed it from the server's response. */
function serve(html: string): HTMLElement {
  const container = document.createElement('div');
  container.append(...new DOMParser().parseFromString(html, 'text/html').body.childNodes);
  document.body.append(container);
  return container;
}

/**
 * Hydrates `node` over the server's HTML. Resolves with the container's HTML at the moment React
 * had attached to it, before any effect ran.
 */
function hydrate(container: HTMLElement, node: ReactNode): Promise<string> {
  return new Promise((resolve) => {
    root = hydrateRoot(
      container,
      <Profiler id="page" onRender={() => resolve(container.innerHTML)}>
        {node}
      </Profiler>,
      { onRecoverableError: onRecoverableError as never },
    );
  });
}

const live = (container: HTMLElement) => container.querySelector('[aria-live="polite"]')!;

describe('hydrating a server-rendered <Dashboard>', () => {
  // Without this the tests below could pass because nothing is being listened to.
  it('is watched by a detector that a real mismatch trips', async () => {
    let where = 'server';
    const Mismatch = () => <p>{where}</p>;
    const container = serve(renderToString(<Mismatch />));
    where = 'browser';
    await hydrate(container, <Mismatch />);
    await vi.waitFor(() => expect(container.textContent).toBe('browser'));
    expect(onRecoverableError.mock.calls.length + error.mock.calls.length).toBeGreaterThan(0);
  });

  it.each(cases)('takes over $name without a mismatch, an error or a warning', async (state) => {
    const { base, spies } = fixtures();
    const callbacks = { onChange: vi.fn(), onModeChange: vi.fn(), onVariablesChange: vi.fn() };
    const page = <Dashboard {...base} {...state.props} {...callbacks} />;
    const container = serve(renderToString(page));
    const served = container.innerHTML;
    expect(served).toContain('tl-root');

    const articles = [...container.querySelectorAll('[data-tl-widget] > article')];

    // The browser draws exactly what the server sent, and asks for nothing yet.
    expect(await hydrate(container, page)).toBe(served);

    // Then the dashboard measures itself and the data loads. View mode stays on the CSS grid;
    // in edit mode react-grid-layout takes over once its code has arrived (decision 197).
    const editing = state.props.defaultMode === 'edit' || state.props.mode === 'edit';
    const grid = editing ? '.react-grid-layout' : '.tl-grid';
    const tiles = state.tiles ?? [];
    await vi.waitFor(() => {
      for (const text of state.loaded ?? state.text) expect(container.textContent).toContain(text);
      expect(container.textContent).not.toContain('Loading');
      if (tiles.length) expect(container.querySelector(grid)).not.toBeNull();
    });
    expect(container.querySelector(editing ? '.tl-grid' : '.react-grid-layout')).toBeNull();
    expect(container.querySelectorAll(`${grid} [data-tl-widget] > article`)).toHaveLength(
      tiles.length,
    );
    // In view mode the tiles are the ones the server sent, never mounted again.
    if (!editing) {
      expect([...container.querySelectorAll('[data-tl-widget] > article')]).toEqual(articles);
    }
    // In edit mode the tile controls arrive with the grid.
    expect(container.querySelectorAll('.tl-drag-handle')).toHaveLength(editing ? tiles.length : 0);
    // Resize handles only in edit mode, and with a `tl:` class, out of the page's CSS (decision 194).
    const handles = [...container.querySelectorAll('.react-resizable-handle')];
    expect(handles).toHaveLength(editing ? tiles.length : 0);
    for (const handle of handles) expect(handle.className).toContain(' tl:');

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    for (const callback of [...Object.values(callbacks), spies.run]) {
      expect(callback).not.toHaveBeenCalled();
    }
    expect(live(container).textContent).toBe('');
  });

  it('calls each data source once, in the browser', async () => {
    const { base, spies } = fixtures();
    const page = <Dashboard {...base} {...cases[0]!.props} />;
    const container = serve(renderToString(page));
    expect(spies.revenue).not.toHaveBeenCalled();
    await hydrate(container, page);
    expect(spies.revenue).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(container.textContent).toContain('$7'));
    // Long enough for a second request to have gone out, had one been started.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(spies.revenue).toHaveBeenCalledTimes(1);
    expect(spies.revenue).toHaveBeenCalledWith({ storeId: 'a' }, expect.anything());
    expect(spies.orders).toHaveBeenCalledTimes(1);
  });

  it('keeps focus in a filter the viewer reached before the scripts arrived', async () => {
    const { base } = fixtures();
    const state = cases.find(({ name }) => name.startsWith('filters'))!;
    const page = <Dashboard {...base} {...state.props} />;
    const container = serve(renderToString(page));
    const search = container.querySelector<HTMLInputElement>('.tl-filters input')!;
    const heading = container.querySelector('h2')!;
    search.focus();
    await hydrate(container, page);
    await vi.waitFor(() => expect(container.textContent).toContain('$9'));
    // The same elements, not copies of them.
    expect(container.querySelector('.tl-filters input')).toBe(search);
    expect(container.querySelector('h2')).toBe(heading);
    expect(document.activeElement).toBe(search);
    expect(search.value).toBe('tea');
    expect(error).not.toHaveBeenCalled();
    expect(onRecoverableError).not.toHaveBeenCalled();
  });

  describe('with data fetched on the server', () => {
    const seeded = cases.filter(({ name }) =>
      ['view mode', 'edit mode from defaultMode', 'filters', 'a form tile'].some((start) =>
        name.startsWith(start),
      ),
    );

    /** The server's HTML and what it hands over, then a browser client that received it. */
    async function served(state: (typeof cases)[number], staleTime?: number) {
      const server = fixtures();
      const onServer = await prefetch(state.props);
      const html = renderToString(
        <Dashboard {...server.base} {...state.props} queryClient={onServer} />,
      );
      // Through JSON, as a framework sends it.
      const sent = JSON.parse(JSON.stringify(dehydrate(onServer))) as ReturnType<typeof dehydrate>;
      const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime } } });
      fill(queryClient, sent);
      const browser = fixtures();
      const page = <Dashboard {...browser.base} {...state.props} queryClient={queryClient} />;
      return { container: serve(html), page, spies: browser.spies };
    }

    it.each(seeded)(
      'takes over $name with its data on screen, and asks for nothing while it is fresh',
      async (state) => {
        const { container, page, spies } = await served(state, 60_000);
        const html = container.innerHTML;
        for (const text of state.loaded!.filter((loaded) => loaded.startsWith('$'))) {
          expect(container.textContent).toContain(text);
        }

        expect(await hydrate(container, page)).toBe(html);

        // The refresh button arrives with the measurement, one per tile that has data. In edit
        // mode react-grid-layout takes over once its code is there (decision 197).
        const editing = state.props.defaultMode === 'edit';
        await vi.waitFor(() => {
          expect(
            container.querySelector(editing ? '.react-grid-layout' : '.tl-grid'),
          ).not.toBeNull();
          for (const text of state.loaded!) expect(container.textContent).toContain(text);
          expect(container.querySelectorAll('button[aria-label="Refresh"]')).toHaveLength(
            editing ? 0 : state.loaded!.filter((loaded) => loaded.startsWith('$')).length,
          );
        });
        expect(container.querySelectorAll('[aria-busy="true"]')).toHaveLength(0);
        // Long enough for a request to have gone out, had one been started.
        await new Promise((resolve) => setTimeout(resolve, 50));
        for (const spy of Object.values(spies)) expect(spy).not.toHaveBeenCalled();
        expect(onRecoverableError).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
        expect(live(container).textContent).toBe('');
      },
    );

    it('fetches again after taking over when the client has no staleTime', async () => {
      const { container, page, spies } = await served(cases[0]!);
      const html = container.innerHTML;
      expect(await hydrate(container, page)).toBe(html);
      expect(spies.revenue).not.toHaveBeenCalled();
      await vi.waitFor(() => {
        expect(spies.revenue).toHaveBeenCalledTimes(1);
        expect(spies.orders).toHaveBeenCalledTimes(1);
      });
      // The data stays on screen while it is fetched again.
      expect(container.textContent).not.toContain('Loading');
      expect(container.textContent).toContain('$100');
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
    });

    it('fetches only what the server left out', async () => {
      const state = cases[0]!;
      const server = fixtures();
      const onServer = await prefetch(state.props, (query) => query.dataSourceId === 'revenue');
      const container = serve(
        renderToString(<Dashboard {...server.base} {...state.props} queryClient={onServer} />),
      );
      const html = container.innerHTML;
      expect(container.textContent).toContain('$100');
      expect(container.textContent).toContain('Loading');
      const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
      fill(queryClient, dehydrate(onServer));
      const { base, spies } = fixtures();
      expect(
        await hydrate(
          container,
          <Dashboard {...base} {...state.props} queryClient={queryClient} />,
        ),
      ).toBe(html);
      await vi.waitFor(() => expect(container.textContent).toContain('$7'));
      expect(spies.orders).toHaveBeenCalledTimes(1);
      expect(spies.revenue).not.toHaveBeenCalled();
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
    });

    describe('and a widget with controls of its own', () => {
      // Like the table widget's sort buttons: in the server's HTML, and so within reach of Tab
      // before the scripts arrive. `shown` lets a test take the buttons away.
      const sorter = (shown = () => true) =>
        defineWidgetType({
          type: 'sorter',
          name: 'Sorter',
          inputs: { primary: { shapes: ['scalar'] } },
          component: ({ data }: WidgetProps) => (
            <div>
              <p>{JSON.stringify(data.primary)}</p>
              {shown() && (
                <>
                  <button type="button">By name</button>
                  <button type="button">By score</button>
                </>
              )}
            </div>
          ),
        });
      const dashboard = {
        ...cases[0]!.props.dashboard,
        widgets: cases[0]!.props.dashboard.widgets.map((widget) => ({ ...widget, type: 'sorter' })),
      };

      /**
       * A page of one or two dashboards with their data, as the server draws it and as the
       * browser hydrates it.
       */
      async function served(type = sorter(), ids = ['one']) {
        const widgetTypes = [type];
        const onServer = await prefetch({ dashboard });
        const page = (queryClient: QueryClient) =>
          ids.map((id) => (
            <div key={id} id={id}>
              <Dashboard
                {...fixtures().base}
                dashboard={dashboard}
                widgetTypes={widgetTypes}
                queryClient={queryClient}
              />
            </div>
          ));
        const received = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
        fill(received, dehydrate(onServer));
        return { container: serve(renderToString(page(onServer))), page: page(received) };
      }
      const button = (within: Element, tile: string, name: string) =>
        [...within.querySelectorAll<HTMLElement>(`[data-tl-widget="${tile}"] button`)].find(
          (found) => found.textContent === name,
        );
      const toolbarButton = (container: Element, name: string) =>
        [...container.querySelectorAll('button')].find((found) => found.textContent === name)!;

      /**
       * Hydrates, waits for the measurement, then presses Edit in `dashboard`. Focus is then on
       * `<body>`, as the Edit button is gone.
       */
      async function edit(container: HTMLElement, page: ReactNode, dashboard: Element = container) {
        await hydrate(container, page);
        await vi.waitFor(() =>
          expect(dashboard.querySelector('button[aria-label="Refresh"]')).not.toBeNull(),
        );
        toolbarButton(dashboard, 'Edit').click();
      }

      it('keeps the control a viewer reached before the scripts arrived, the same element', async () => {
        const { container, page } = await served();
        // Tab reaches it: the server's HTML has the widget's buttons, though none of tileloom's.
        const before = button(container, 'orders', 'By score')!;
        before.focus();
        expect(document.activeElement).toBe(before);

        expect(await hydrate(container, page)).toBe(container.innerHTML);
        await vi.waitFor(() =>
          expect(container.querySelector('button[aria-label="Refresh"]')).not.toBeNull(),
        );
        // View mode keeps the CSS grid, so nothing is mounted again (decision 197).
        expect(container.querySelector('.react-grid-layout')).toBeNull();
        expect(before.isConnected).toBe(true);
        expect(document.activeElement).toBe(before);
        expect(onRecoverableError).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
        expect(live(container).textContent).toBe('');
      });

      it('keeps focus on a control reached while the grid of the first Edit downloads', async () => {
        const { container, page } = await served();
        await edit(container, page);
        const before = button(container, 'orders', 'By score')!;
        before.focus();
        await vi.waitFor(() =>
          expect(container.querySelector('.react-grid-layout')).not.toBeNull(),
        );
        await vi.waitFor(() => expect(document.activeElement).not.toBe(document.body));

        // The grid mounted the tile again, so it is a new button: the same one of the same tile.
        const after = button(container.querySelector('.react-grid-layout')!, 'orders', 'By score');
        expect(before.isConnected).toBe(false);
        expect(document.activeElement).toBe(after);
        expect(onRecoverableError).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
      });

      it('keeps it in the right dashboard when two on a page have the same widgets', async () => {
        const { container, page } = await served(sorter(), ['one', 'two']);
        const two = container.querySelector('#two')!;
        await edit(container, page, two);
        button(two, 'revenue', 'By name')!.focus();
        await vi.waitFor(() => expect(two.querySelector('.react-grid-layout')).not.toBeNull());
        await vi.waitFor(() => expect(document.activeElement).not.toBe(document.body));
        expect(document.activeElement).toBe(button(two, 'revenue', 'By name'));
        expect(onRecoverableError).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
      });

      it('leaves focus alone when it is not in a tile', async () => {
        const { container, page } = await served();
        await edit(container, page);
        const save = toolbarButton(container, 'Save');
        save.focus();
        await vi.waitFor(() =>
          expect(container.querySelector('.react-grid-layout')).not.toBeNull(),
        );
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(document.activeElement).toBe(save);
      });

      it('gives up on a control that is gone, and takes focus from nowhere later', async () => {
        let shown = true;
        const { container, page } = await served(sorter(() => shown));
        await edit(container, page);
        button(container, 'orders', 'By score')!.focus();
        // The widget draws no buttons when the grid mounts it.
        shown = false;
        await vi.waitFor(() =>
          expect(container.querySelector('.react-grid-layout')).not.toBeNull(),
        );
        expect(button(container, 'orders', 'By score')).toBeUndefined();
        // More frames than the dashboard looks for the control.
        for (let frame = 0; frame < 12; frame++) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        expect(document.activeElement).toBe(document.body);

        // The viewer has moved on, and the next render of the dashboard draws the buttons again.
        shown = true;
        const cancel = toolbarButton(container, 'Cancel');
        cancel.focus();
        cancel.click();
        await vi.waitFor(() => expect(button(container, 'orders', 'By score')).toBeDefined());
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(document.activeElement!.closest('[data-tl-widget]')).toBeNull();
      });
    });

    it('shows cached data in the first commit of an app that only renders in the browser', async () => {
      const state = cases[0]!;
      const { base, spies } = fixtures();
      const queryClient = await prefetch(
        state.props,
        undefined,
        new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } }),
      );
      const container = document.createElement('div');
      document.body.append(container);
      const first = await new Promise<string>((resolve) => {
        root = createRoot(container);
        root.render(
          <Profiler id="page" onRender={() => resolve(container.textContent)}>
            <Dashboard {...base} {...state.props} queryClient={queryClient} />
          </Profiler>,
        );
      });
      expect(first).toContain('$100');
      expect(first).toContain('$7');
      expect(first).not.toContain('Loading');
      await vi.waitFor(() =>
        expect(container.querySelector('button[aria-label="Refresh"]')).not.toBeNull(),
      );
      expect(container.querySelector('.react-grid-layout')).toBeNull();
      expect(spies.revenue).not.toHaveBeenCalled();
    });
  });
});
