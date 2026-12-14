// Renders a dashboard from the built @tileloom/react on a server and hydrates it, in plain Node
// with no bundler, the way an app's server does. tests/ssr.test.ts runs this file on the
// workspace's React and on React 18. It prints one line of JSON and exits with 1 when React
// reported anything: a server warning, a hydration mismatch or a recoverable error.
//
// With `--stream` the server uses renderToPipeableStream and the script stops before the browser
// part: React's streaming renderer and its browser renderer can't share a process without a
// "multiple renderers" warning that no real app would see.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { createElement as h, Fragment, lazy, StrictMode, version } from 'react';
import { renderToPipeableStream, renderToString } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import {
  Dashboard,
  defineAction,
  defineDataSource,
  defineWidgetType,
  formWidget,
} from '../packages/react/dist/index.js';
import { dashboardQueries } from '../packages/core/dist/queries.js';

// The TanStack Query that the built @tileloom/react loads, as the ES module it imports. This
// folder has none of its own, and a second copy would be a different `QueryClient`.
const queryPackage = createRequire(
  new URL('../packages/react/package.json', import.meta.url),
).resolve('@tanstack/react-query/package.json');
const { dehydrate, hydrate, QueryClient } = await import(
  pathToFileURL(
    join(
      dirname(queryPackage),
      JSON.parse(readFileSync(queryPackage, 'utf8')).exports['.'].import.default,
    ),
  ).href
);

const streaming = process.argv.includes('--stream');
const problems = [];
// What React reports while a deliberate mistake is rendered. If that stays empty this script
// couldn't see a real problem either, for example because React's production build is loaded.
const expected = [];
let reported = problems;
for (const level of ['error', 'warn']) {
  console[level] = (...args) => reported.push(`console.${level}: ${args.map(String).join(' ')}`);
}
function finish(canary) {
  if (!canary) problems.push('a deliberate mistake went unnoticed: is this a production React?');
  process.stdout.write(`${JSON.stringify({ react: version, streaming, canary, problems })}\n`);
  process.exit(problems.length ? 1 : 0);
}

const calls = { revenue: 0, run: 0 };
const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  query: async () => {
    calls.revenue += 1;
    return { value: 100 };
  },
});
const createOrder = defineAction({
  id: 'create-order',
  name: 'Create order',
  run: async () => {
    calls.run += 1;
  },
});
// A control of its own, like the table widget's sort buttons.
const Kpi = ({ data }) =>
  h(
    Fragment,
    null,
    h('p', null, `value ${data.primary[0].data.value}`),
    h('button', { type: 'button' }, 'Details'),
  );
const kpi = defineWidgetType({
  type: 'kpi',
  name: 'KPI',
  inputs: { primary: { shapes: ['scalar'] } },
  component: Kpi,
});
// The same widget as a host that splits its code would register it.
const lazyKpi = { ...kpi, component: lazy(async () => ({ default: Kpi })) };

const dashboard = {
  version: 2,
  title: 'Sales',
  variables: [
    { name: 'search', type: 'text', label: 'Search' },
    { name: 'period', type: 'dateRange', label: 'Period' },
  ],
  // Not packed, and wider than the grid: the server has to place these as the grid will.
  layout: {
    lg: [
      { i: 'revenue', x: 0, y: 2, w: 4, h: 2 },
      { i: 'form', x: 10, y: 5, w: 4, h: 4 },
    ],
  },
  widgets: [
    {
      id: 'revenue',
      type: 'kpi',
      title: 'Revenue',
      queries: [{ slot: 'primary', dataSourceId: 'revenue' }],
    },
    {
      id: 'form',
      type: 'form',
      title: 'New order',
      queries: [],
      options: { action: 'create-order' },
    },
  ],
};

const page = (props) =>
  h(Dashboard, {
    dashboard,
    widgetTypes: [kpi, formWidget],
    dataSources: [revenue],
    actions: [createOrder],
    initialVariables: { search: 'tea' },
    ...props,
  });

function renderToStream(node) {
  return new Promise((resolve, reject) => {
    let html = '';
    const sink = new Writable({
      write(chunk, _encoding, done) {
        html += chunk;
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

// On the server: no window and no document yet.
const render = streaming ? renderToStream : async (node) => renderToString(node);
reported = expected;
// React warns about `class` in its development build.
await render(h('p', { class: 'canary' }, 'canary'));
reported = problems;
const serverCanary = expected.length > 0;
const servedView = await render(page());
const servedEdit = await render(page({ defaultMode: 'edit' }));
// For the mismatch the browser part makes on purpose.
const servedCanary = renderToString(h('p', null, 'from the server'));
for (const [name, html] of Object.entries({ servedView, servedEdit })) {
  const articles = html.match(/<article/g)?.length ?? 0;
  if (articles !== 2) problems.push(`${name}: ${articles} tile frames in the HTML, expected 2`);
  if (!html.includes('Loading')) problems.push(`${name}: no "Loading" in the HTML`);
  if (html.includes('<!--$')) problems.push(`${name}: a Suspense boundary in the HTML`);
  if (/<div class="tl-grid[ "][^]*<button/.test(html)) problems.push(`${name}: a button in a tile`);
}
if (calls.revenue || calls.run) problems.push('a data source or action ran on the server');

// The same page with its data fetched first, as a host does with @tileloom/core/queries.
const fetched = new QueryClient();
const queries = dashboardQueries(dashboard, {
  dataSources: [revenue],
  initialVariables: { search: 'tea' },
});
if (queries.length !== 1) problems.push(`dashboardQueries listed ${queries.length} queries, not 1`);
await Promise.all(queries.map((query) => fetched.prefetchQuery(query)));
if (calls.revenue !== 1) problems.push(`prefetching ran the data source ${calls.revenue} times`);
const servedData = await render(page({ queryClient: fetched }));
if (!servedData.includes('value 100')) problems.push('servedData: no data in the HTML');
if ((servedData.match(/Loading/g)?.length ?? 0) !== 1) {
  problems.push('servedData: expected "Loading" once, in the form tile');
}
if (/<!--\$[?!]/.test(servedData)) problems.push('servedData: an unfinished Suspense boundary');
// The widget's own button is there. tileloom's Refresh comes when the grid takes over.
const inTiles = servedData.match(/<div class="tl-grid[ "][^]*/)?.[0] ?? '';
if ((inTiles.match(/<button/g)?.length ?? 0) !== 1 || !inTiles.includes('Details</button>')) {
  problems.push("servedData: expected the widget's own button in a tile, and no other");
}
// A widget made with React.lazy: a streaming renderer waits for its code, and renderToString
// leaves the tile on "Loading" without throwing.
const servedLazy = await render(page({ queryClient: fetched, widgetTypes: [lazyKpi, formWidget] }));
if (servedLazy.includes('value 100') !== streaming) {
  problems.push(`servedLazy: the lazy widget ${streaming ? "isn't" : 'is'} in the HTML`);
}
if (calls.revenue !== 1) problems.push('rendering with fetched data ran the data source');
// What the server hands to the browser, through JSON as a framework sends it.
const handedOver = JSON.parse(JSON.stringify(dehydrate(fetched)));
if (streaming) finish(serverCanary);

// In the browser.
const dom = new JSDOM(
  `<!doctype html><div id="view">${servedView}</div><div id="edit">${servedEdit}</div><div id="data">${servedData}</div><div id="canary">${servedCanary}</div>`,
  { pretendToBeVisual: true },
);
for (const name of [
  'window',
  'document',
  'navigator',
  'Node',
  'Element',
  'HTMLElement',
  'HTMLIFrameElement',
  'Event',
  'MutationObserver',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'getComputedStyle',
  'CSS',
]) {
  Object.defineProperty(globalThis, name, {
    value: dom.window[name],
    configurable: true,
    writable: true,
  });
}
const { createRoot, hydrateRoot } = await import('react-dom/client');
const container = (id) => dom.window.document.getElementById(id);
const report = (id) => ({
  onRecoverableError: (error) => problems.push(`${id}: recoverable error: ${error?.message}`),
});
const settle = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(condition, what) {
  for (let tries = 0; tries < 200 && !condition(); tries++) await settle(10);
  if (!condition()) problems.push(`timed out waiting for ${what}`);
}

// React 18 reports a text mismatch through console.error, React 19 as a recoverable error.
expected.length = 0;
reported = expected;
hydrateRoot(container('canary'), h('p', null, 'from the browser'), {
  onRecoverableError: (error) => expected.push(String(error)),
});
await until(() => container('canary').textContent === 'from the browser', 'the canary');
reported = problems;
const browserCanary = expected.length > 0;

const before = calls.revenue;
hydrateRoot(container('view'), page(), report('view'));
hydrateRoot(container('edit'), page({ defaultMode: 'edit' }), report('edit'));
// View mode keeps the CSS grid; edit mode's grid arrives with its own file (decision 197).
for (const [id, grid] of [
  ['view', '.tl-grid'],
  ['edit', '.react-grid-layout'],
]) {
  await until(
    () =>
      container(id).textContent.includes('value 100') &&
      container(id).textContent.includes('Create order') &&
      container(id).querySelector(grid),
    `the data and the form in "${id}"`,
  );
}
if (container('view').querySelector('.react-grid-layout')) {
  problems.push('view mode drew the drag-and-resize grid');
}
await settle(50);
// Each dashboard has its own cache, so two requests: one per dashboard, none repeated.
if (calls.revenue - before !== 2) {
  problems.push(`the data source ran ${calls.revenue - before} times for 2 dashboards`);
}
if (calls.run) problems.push('an action ran without a submit');
if (container('edit').querySelectorAll('.tl-drag-handle').length !== 2) {
  problems.push('edit mode has no move handles after hydration');
}

// The page that came with its data: the browser's client is filled from what the server sent,
// and while that is fresh no request goes out.
const received = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
hydrate(received, handedOver);
const ran = calls.revenue;
// A viewer can reach the widget's button with Tab before the scripts arrive. The tile is mounted
// again at the measurement, when it moves into its own element, and focus has to end up on the
// same button of the new tile (decision 150). The first Edit's grid keeps the tile mounted, so
// focus stays on that very button (decision 197).
const details = () => container('data').querySelector('[data-tl-widget="revenue"] p + button');
const reached = details();
reached.focus();
// A mismatch with the server's HTML would be reported as it is for the other two.
hydrateRoot(container('data'), page({ queryClient: received }), report('data'));
await until(
  () =>
    container('data').querySelector('button[aria-label="Refresh"]') &&
    container('data').textContent.includes('value 100') &&
    container('data').textContent.includes('Create order'),
  'the measurement, the data and the form in "data"',
);
await settle(50);
if (reached.isConnected)
  problems.push('data: the tile was not mounted again, so focus proves nothing');
if (dom.window.document.activeElement !== details()) {
  problems.push("data: focus left the widget's button at the measurement");
}
const again = details();
const editButton = [...container('data').querySelectorAll('button')].find(
  (button) => button.textContent === 'Edit',
);
editButton.click();
again.focus();
await until(() => container('data').querySelector('.react-grid-layout'), 'the grid in "data"');
await settle(50);
if (!again.isConnected || details() !== again) {
  problems.push('data: the first Edit mounted the tile again');
}
if (dom.window.document.activeElement !== again) {
  problems.push("data: focus left the widget's button when the grid took over");
}
if (calls.revenue !== ran) problems.push('data: the browser fetched what the server had sent');
if (container('data').querySelectorAll('[aria-busy="true"]').length) {
  problems.push('data: a tile is busy after hydration');
}

// StrictMode mounts everything twice, and React 18 runs effect cleanups in between. Nothing may
// take focus on mount, in either mode (decision 197).
dom.window.document.activeElement.blur();
for (const defaultMode of ['view', 'edit']) {
  const strict = dom.window.document.body.appendChild(dom.window.document.createElement('div'));
  const root = createRoot(strict);
  root.render(h(StrictMode, null, page({ defaultMode })));
  // Refresh and the move handles come with the measurement.
  await until(
    () => strict.querySelector('button[aria-label="Refresh"], .tl-drag-handle'),
    `the measurement in StrictMode, ${defaultMode} mode`,
  );
  await settle(50);
  const focused = dom.window.document.activeElement;
  if (focused !== dom.window.document.body) {
    problems.push(
      `StrictMode, ${defaultMode} mode: focus moved on mount to "${focused.textContent}"`,
    );
  }
  root.unmount();
}

finish(serverCanary && browserCanary);
