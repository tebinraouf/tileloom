import { Profiler, type ReactNode } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { Dashboard } from './Dashboard';
import { cases, fixtures } from './test/ssr-fixtures';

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

    // The browser draws exactly what the server sent, and asks for nothing yet.
    expect(await hydrate(container, page)).toBe(served);

    // Then the dashboard measures itself, the grid takes over and the data loads.
    await vi.waitFor(() => {
      for (const text of state.loaded ?? state.text) expect(container.textContent).toContain(text);
      expect(container.textContent).not.toContain('Loading');
      expect(container.querySelector('.tl-grid')).toBeNull();
    });
    const tiles = state.tiles ?? [];
    expect(
      container.querySelectorAll('.react-grid-layout [data-tl-widget] > article'),
    ).toHaveLength(tiles.length);
    // In edit mode the tile controls arrive with the grid.
    const editing = state.props.defaultMode === 'edit' || state.props.mode === 'edit';
    expect(container.querySelectorAll('.tl-drag-handle')).toHaveLength(editing ? tiles.length : 0);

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
});
