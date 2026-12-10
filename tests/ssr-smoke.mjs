// Renders a dashboard from the built @tileloom/react on a server and hydrates it, in plain Node
// with no bundler, the way an app's server does. tests/ssr.test.ts runs this file on the
// workspace's React and on React 18. It prints one line of JSON and exits with 1 when React
// reported anything: a server warning, a hydration mismatch or a recoverable error.
//
// With `--stream` the server uses renderToPipeableStream and the script stops before the browser
// part: React's streaming renderer and its browser renderer can't share a process without a
// "multiple renderers" warning that no real app would see.
import { Writable } from 'node:stream';
import { createElement as h, version } from 'react';
import { renderToPipeableStream, renderToString } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import {
  Dashboard,
  defineAction,
  defineDataSource,
  defineWidgetType,
  formWidget,
} from '../packages/react/dist/index.js';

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
const kpi = defineWidgetType({
  type: 'kpi',
  name: 'KPI',
  inputs: { primary: { shapes: ['scalar'] } },
  component: ({ data }) => h('p', null, `value ${data.primary[0].data.value}`),
});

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
  if (/<div class="tl-grid"[^]*<button/.test(html)) problems.push(`${name}: a button in a tile`);
}
if (calls.revenue || calls.run) problems.push('a data source or action ran on the server');
if (streaming) finish(serverCanary);

// In the browser.
const dom = new JSDOM(
  `<!doctype html><div id="view">${servedView}</div><div id="edit">${servedEdit}</div><div id="canary">${servedCanary}</div>`,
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
]) {
  Object.defineProperty(globalThis, name, {
    value: dom.window[name],
    configurable: true,
    writable: true,
  });
}
const { hydrateRoot } = await import('react-dom/client');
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
for (const id of ['view', 'edit']) {
  await until(
    () =>
      container(id).textContent.includes('value 100') &&
      container(id).textContent.includes('Create order') &&
      container(id).querySelector('.react-grid-layout'),
    `the data and the form in "${id}"`,
  );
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

finish(serverCanary && browserCanary);
