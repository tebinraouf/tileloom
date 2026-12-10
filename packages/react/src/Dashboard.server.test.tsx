// @vitest-environment node
// No window and no document here, as on a server: reaching for either while rendering throws.
import { Writable } from 'node:stream';
import type { ReactNode } from 'react';
import { renderToPipeableStream, renderToString } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { Dashboard } from './Dashboard';
import { cases, fixtures } from './test/ssr-fixtures';

/** Waits for everything, as a crawler or a static build would, so a suspended tile would show. */
function renderToStream(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let html = '';
    const sink = new Writable({
      write(chunk: Buffer, _encoding, done) {
        html += chunk.toString();
        done();
      },
      final(done) {
        resolve(html);
        done();
      },
    });
    const { pipe } = renderToPipeableStream(node, {
      onAllReady: () => pipe(sink),
      onShellError: reject,
      onError: reject,
    });
  });
}

const renderers = [
  ['renderToString', async (node: ReactNode) => renderToString(node)],
  ['renderToPipeableStream', renderToStream],
] as const;

const FOCUSABLE =
  'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]';

let error: MockInstance;
let warn: MockInstance;
beforeEach(() => {
  error = vi.spyOn(console, 'error').mockImplementation(() => {});
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

it('runs where a server does: no DOM, and a React that warns', async () => {
  expect(typeof window).toBe('undefined');
  expect(typeof document).toBe('undefined');
  // React only warns in its development build. `class` is a mistake it warns about there.
  for (const [, render] of renderers) await render(<p {...{ class: 'canary' }}>canary</p>);
  expect(error).toHaveBeenCalledTimes(renderers.length);
  expect(String(error.mock.calls[0]![0])).toContain('Invalid DOM property');
});

describe.each(renderers)('<Dashboard> through %s', (_name, render) => {
  it.each(cases)('draws $name without an error, a warning or a request', async (state) => {
    const { base, spies } = fixtures();
    const onChange = vi.fn();
    const onModeChange = vi.fn();
    const onVariablesChange = vi.fn();
    const html = await render(
      <Dashboard
        {...base}
        {...state.props}
        onChange={onChange}
        onModeChange={onModeChange}
        onVariablesChange={onVariablesChange}
      />,
    );

    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    for (const spy of [...Object.values(spies), onChange, onModeChange, onVariablesChange]) {
      expect(spy).not.toHaveBeenCalled();
    }
    // No Suspense boundary, resolved (`$`), pending (`$?`) or left for the browser (`$!`).
    expect(html).not.toContain('<!--$');
    expect(html).not.toContain('<template');

    const { document: page } = new JSDOM(html).window;
    const root = page.querySelector('section.tl-root')!;
    // A dashboard that can't be loaded has no title to be named by.
    const loads = state.tiles !== undefined;
    expect(root.getAttribute('aria-label')).toBe((loads && state.props.dashboard.title) || null);
    for (const text of state.text) expect(root.textContent).toContain(text);

    // One frame per widget, in the saved order, each named by its heading.
    const tiles = [...root.querySelectorAll('.tl-grid > [data-tl-widget] > article')];
    expect(tiles.map((tile) => tile.querySelector('h3')!.textContent)).toEqual(state.tiles ?? []);
    for (const tile of tiles) {
      expect(page.getElementById(tile.getAttribute('aria-labelledby')!)).toBe(
        tile.querySelector('h3'),
      );
    }
    expect(root.querySelectorAll('article')).toHaveLength(tiles.length);
    expect(root.querySelector('.react-grid-layout')).toBeNull();

    // Nothing to press inside a tile until the dashboard is live, in edit mode too.
    expect(root.querySelectorAll(`.tl-grid :is(${FOCUSABLE})`)).toHaveLength(0);
    const buttons = [...root.querySelectorAll('button')].map(
      (button) => button.getAttribute('aria-label') ?? button.textContent,
    );
    expect(buttons).toEqual(state.buttons);
    expect(root.querySelector('dialog')).toBeNull();

    const live = root.querySelectorAll('[aria-live]');
    expect(live).toHaveLength(1);
    expect(live[0]!.getAttribute('aria-live')).toBe('polite');
    expect(live[0]!.textContent).toBe('');
    expect(root.querySelector('[role="alert"]') === null).toBe(loads);
  });

  it('places each tile for all five breakpoints, packed as the grid will pack them', async () => {
    const { base } = fixtures();
    const html = await render(<Dashboard {...base} {...cases[0]!.props} rowHeight={40} />);
    const { document: page } = new JSDOM(html).window;
    expect(page.querySelector('.tl-grid')!.getAttribute('style')).toBe('grid-auto-rows:40px');
    const style = (id: string) =>
      page.querySelector(`[data-tl-widget="${id}"]`)!.getAttribute('style');
    expect(style('revenue')).toBe(
      '--lg:1/1/span 3/span 4;--md:1/1/span 3/span 3;--sm:1/1/span 3/span 2;--xs:1/1/span 3/span 2;--xxs:1/1/span 3/span 2',
    );
    // Saved two rows down in `lg`, with nothing above it: it's drawn in the first row.
    expect(style('orders')).toBe(
      '--lg:1/5/span 3/span 4;--md:1/4/span 3/span 3;--sm:1/3/span 3/span 2;--xs:1/3/span 3/span 2;--xxs:4/1/span 3/span 2',
    );
  });

  it('places the tiles as if a layout entry without a widget were not there', async () => {
    const { base } = fixtures();
    const { dashboard } = cases[0]!.props;
    const ghost = { i: 'ghost', x: 0, y: 0, w: 12, h: 3 };
    const html = await render(
      <Dashboard
        {...base}
        dashboard={{ ...dashboard, layout: { lg: [ghost, ...dashboard.layout.lg] } }}
      />,
    );
    const plain = await render(<Dashboard {...base} dashboard={dashboard} />);
    const styles = (markup: string) =>
      [...new JSDOM(markup).window.document.querySelectorAll('[data-tl-widget]')].map((tile) =>
        tile.getAttribute('style'),
      );
    // react-grid-layout packs only the tiles it draws, so the server must not leave a gap either.
    expect(styles(html)).toEqual(styles(plain));
    expect(styles(html)[0]).toContain('--lg:1/1/');
  });

  it('shows "Loading" in a tile, marked busy and announced as a status', async () => {
    const { base } = fixtures();
    const html = await render(<Dashboard {...base} {...cases[0]!.props} />);
    const { document: page } = new JSDOM(html).window;
    const status = page.querySelector('article [role="status"]')!;
    expect(status.textContent).toBe('Loading');
    expect(status.closest('[aria-busy="true"]')).not.toBeNull();
  });

  it('fills the filter bar from the defaults and the valid starting values', async () => {
    const { base } = fixtures();
    const state = cases.find(({ name }) => name.startsWith('filters'))!;
    const html = await render(<Dashboard {...base} {...state.props} />);
    const { document: page } = new JSDOM(html).window;
    const group = page.querySelector('[role="group"][aria-label="Filters"]')!;
    expect(group.classList.contains('tl-filters')).toBe(true);
    const named = (label: string) =>
      [...group.querySelectorAll('label')].find((found) => found.textContent === label)!;
    const control = (label: string) =>
      page.getElementById(named(label).getAttribute('for')!) as HTMLInputElement;
    expect(control('Search').getAttribute('value')).toBe('tea');
    expect(control('Limit').getAttribute('value')).toBe('10');
    expect(control('Region').querySelector('option[selected]')!.getAttribute('value')).toBe(
      'south',
    );
    expect(
      [...group.querySelectorAll('input[type="date"]')].map((input) =>
        input.getAttribute('aria-label'),
      ),
    ).toEqual(['Period, from', 'Period, to']);
    // Search and Region differ from their defaults, so there is something to reset.
    expect(group.querySelector('.tl-reset')!.getAttribute('aria-disabled')).toBe('false');
    expect(group.querySelector('[aria-invalid="true"]')).toBeNull();
  });

  it('gives two dashboards on one page ids that do not collide', async () => {
    const { base } = fixtures();
    const state = cases.find(({ name }) => name.startsWith('filters'))!;
    const html = await render(
      <>
        <Dashboard {...base} {...state.props} defaultMode="edit" />
        <Dashboard {...base} {...state.props} defaultMode="edit" />
      </>,
    );
    const { document: page } = new JSDOM(html).window;
    const ids = [...page.querySelectorAll('[id]')].map((element) => element.id);
    expect(ids.length).toBeGreaterThan(10);
    expect(new Set(ids).size).toBe(ids.length);
    for (const attribute of ['for', 'aria-labelledby', 'aria-describedby']) {
      for (const element of page.querySelectorAll(`[${attribute}]`)) {
        expect(ids).toContain(element.getAttribute(attribute));
      }
    }
  });
});
