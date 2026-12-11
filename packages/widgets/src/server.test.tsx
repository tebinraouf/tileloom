// @vitest-environment node
// No window and no document here, as on a server. A host that fetches data on the server
// (`dashboardQueries` in @tileloom/core/queries) has these components rendered there.
import { Writable } from 'node:stream';
import type { ComponentType, ReactNode } from 'react';
import { renderToPipeableStream, renderToString } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import * as z4 from 'zod/v4/core';
import type {
  ReactWidgetType,
  SeriesResult,
  ShapedResult,
  TableResult,
  WidgetProps,
} from '@tileloom/react';
import { createBarWidget } from './bar';
import { createKpiWidget } from './kpi';
import { createLineWidget } from './line';
import { createListWidget } from './list';
import { createTableWidget } from './table';
import { VIRTUALIZE_AFTER } from './virtual-window';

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

const people = (count: number): TableResult => ({
  columns: [
    { key: 'name', label: 'Name', type: 'string' },
    { key: 'score', label: 'Score', type: 'number' },
  ],
  rows: Array.from({ length: count }, (_, index) => ({ name: `Person ${index}`, score: index })),
});
const sales: SeriesResult = {
  x: { type: 'string', label: 'Day' },
  series: [
    {
      key: 'sales',
      label: 'Sales',
      points: [
        ['Mon', 10],
        ['Tue', 30],
      ],
    },
  ],
};

/** A widget type's component with its options parsed, as `<Dashboard>` renders it. */
// `any` lets widget types with different options schemas share this helper.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function tile(type: ReactWidgetType<any>, data: Record<string, ShapedResult[]>) {
  const Component = type.component as ComponentType<WidgetProps<unknown>>;
  return (
    <Component
      widget={{ id: 'w', type: type.type, queries: [] }}
      data={data}
      options={z4.parse(type.optionsSchema!, {})}
      isRefreshing={false}
    />
  );
}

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
  for (const [, render] of renderers) await render(<p {...{ class: 'canary' }}>canary</p>);
  expect(error).toHaveBeenCalledTimes(renderers.length);
});

describe.each(renderers)('the widgets through %s', (_name, render) => {
  /** Renders, and fails on anything React or a widget reported. */
  async function draw(node: ReactNode): Promise<Document> {
    const html = await render(node);
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(html).not.toContain('<!--$');
    return new JSDOM(html).window.document;
  }

  it('draws a KPI with its number in the locale it was given', async () => {
    const page = await draw(
      tile(createKpiWidget({ locale: 'de-DE' }), {
        value: [{ shape: 'scalar', data: { value: 16993.75, unit: 'USD' } }],
      }),
    );
    expect(page.body.textContent).toContain('16.993,75');
  });

  it('draws every row of a table and of a list that are not virtualized', async () => {
    const data = people(VIRTUALIZE_AFTER);
    const table = await draw(
      tile(createTableWidget({ locale: 'en-US' }), { rows: [{ shape: 'table', data }] }),
    );
    expect(table.querySelectorAll('tbody tr')).toHaveLength(VIRTUALIZE_AFTER);
    const list = await draw(
      tile(createListWidget({ locale: 'en-US' }), { items: [{ shape: 'table', data }] }),
    );
    expect(list.querySelectorAll('li')).toHaveLength(VIRTUALIZE_AFTER);
    expect(list.body.textContent).toContain('Person 99');
  });

  // Which rows are in view is only known once the browser has measured the scroller.
  it('draws a 150-row table as its header and row count, and the rows in the browser', async () => {
    const page = await draw(
      tile(createTableWidget({ locale: 'en-US' }), {
        rows: [{ shape: 'table', data: people(150) }],
      }),
    );
    expect([...page.querySelectorAll('th')].map((cell) => cell.textContent)).toEqual([
      'Name',
      'Score',
    ]);
    expect(page.querySelector('table')!.getAttribute('aria-rowcount')).toBe('151');
    // One spacer row stands in for all of them.
    expect(page.body.textContent).not.toContain('Person');
    expect(page.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('draws a 150-item list without its items, and the items in the browser', async () => {
    const page = await draw(
      tile(createListWidget({ locale: 'en-US' }), {
        items: [{ shape: 'table', data: people(150) }],
      }),
    );
    expect(page.body.textContent).not.toContain('Person 0');
  });

  it.each([
    ['line', createLineWidget({ locale: 'en-US' })],
    ['bar', createBarWidget({ locale: 'en-US' })],
  ])('draws a %s chart as its data table, and the plot in the browser', async (_type, widget) => {
    const page = await draw(tile(widget, { primary: [{ shape: 'series', data: sales }] }));
    expect(page.querySelector('canvas')).toBeNull();
    const cells = [...page.querySelectorAll('table td, table th')].map((cell) => cell.textContent);
    expect(cells).toEqual(expect.arrayContaining(['Sales', 'Mon', '10', 'Tue', '30']));
  });
});
