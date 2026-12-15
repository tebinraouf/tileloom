// The browser smoke test every example has to pass. All examples are the same dashboard, so
// there is one test, kept here and not in the examples: a copy of an example carries no test
// tooling. test.mjs calls it with a way to start the built example.
// The functions passed to `page.evaluate` and `addInitScript` run in the page.
/* global document, window, getComputedStyle, requestAnimationFrame */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import path from 'node:path';
import fc from 'fast-check';
import { chromium } from 'playwright';
import { computed, middle, unmarked, VITE_STARTER_CSS } from './host-css.mjs';

const MONEY = /\$[\d,]+\.\d\d/;
const DAMAGED = '{not json';

/**
 * Polls until `check` returns something truthy, and fails with `what` when it never does. `what`
 * can be a function, for text that is only known at the end.
 */
async function until(check, what, timeout = 15_000) {
  const end = Date.now() + timeout;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) {
      assert.fail(
        `Waited ${timeout / 1000} s for this: ${typeof what === 'function' ? what() : what}`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

const sent = (request) => `${request.method()} ${request.url()}`;

/**
 * Collects everything that counts as a problem on a page: console errors and warnings (React
 * reports a hydration mismatch this way), uncaught errors, requests that failed and responses
 * from 400 up. Each is recorded with the step it happened in, which `step()` returns. `open`
 * holds the requests that have neither finished nor failed yet, and `requests` every request the
 * page sent.
 */
function watch(page, step) {
  const problems = [];
  const responses = [];
  const requests = [];
  const open = new Set();
  const problem = (what) => problems.push(`${what} during "${step()}"`);
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) {
      problem(`console ${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => problem(`page error: ${error.message}`));
  page.on('request', (request) => {
    requests.push(request);
    open.add(request);
  });
  page.on('requestfinished', (request) => open.delete(request));
  page.on('requestfailed', (request) => {
    open.delete(request);
    problem(
      `request failed: ${sent(request)} (${request.failure()?.errorText ?? 'no reason given'})`,
    );
  });
  page.on('response', (response) => {
    responses.push(response);
    if (response.status() >= 400) problem(`${response.status()}: ${sent(response.request())}`);
  });
  return { problems, responses, requests, open };
}

/**
 * Waits until none of the page's requests is still open. Call it before every navigation the
 * test makes: the browser cancels what is open when it navigates, and a cancelled request
 * counts as a problem. `before` names the navigation, for the failure text.
 */
const quiet = (open, before) =>
  until(
    () => open.size === 0,
    () =>
      `the page's requests to finish before ${before}. Still open: ` +
      [...open].map(sent).join(', '),
  );

const tile = (page, name) => page.getByRole('article', { name, exact: true });
const text = (locator) => locator.innerText();

/** Waits until the dashboard called `title` shows its four tiles and none is still loading. */
async function dashboardShown(page, title) {
  await page.getByRole('heading', { level: 2, name: title, exact: true }).waitFor();
  await until(async () => {
    const tiles = await page.getByRole('article').allInnerTexts();
    return tiles.length === 4 && !tiles.some((content) => content.includes('Loading'));
  }, 'four tiles, none of them loading');
}

/**
 * The three data tiles show what the server sent. The chart's drawing code arrives through
 * import() after its data (decision 196), so the drawing is waited for. A bundler that dropped
 * the chart's registration of its ECharts parts would leave it without one.
 */
async function dataShown(page) {
  await until(async () => MONEY.test(await text(tile(page, 'Revenue'))), 'revenue as money');
  await tile(page, 'Top products').getByRole('listitem').first().waitFor();
  await until(async () => {
    const widths = await tile(page, 'Items sold per day')
      .locator('canvas, svg')
      .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().width));
    return widths.some((width) => width > 100);
  }, 'a chart drawing wider than 100px');
}

/**
 * Each tile's direction and rectangle, measured from the dashboard's top left corner, and
 * whether the page scrolls sideways.
 */
const tilesDrawn = (page) =>
  page.evaluate(() => {
    const root = document.querySelector('.tl-root').getBoundingClientRect();
    const { scrollWidth, clientWidth } = document.documentElement;
    return {
      sideways: scrollWidth > clientWidth,
      tiles: [...document.querySelectorAll('[data-tl-widget]')].map((node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return {
          id: node.dataset.tlWidget,
          dir: getComputedStyle(node).direction,
          x: x - root.x,
          y: y - root.y,
          width,
          height,
        };
      }),
    };
  });

/** Fails when a tile of `drawn` is more than 1px away from where `before` has it. */
function samePlaces(drawn, before, where, keys = ['x', 'y', 'width', 'height']) {
  assert.deepEqual(
    drawn.map((tile) => tile.id),
    before.map((tile) => tile.id),
    `${where}: the tiles`,
  );
  for (const [index, tile] of drawn.entries()) {
    for (const key of keys) {
      const moved = tile[key] - before[index][key];
      assert.ok(Math.abs(moved) <= 1, `${where}: ${tile.id} is ${moved}px off in ${key}`);
    }
  }
}

/** Whether a request is for data: `/api/` is the one address every example serves it from. */
const forData = (request) => new URL(request.url()).pathname.startsWith('/api/');

/**
 * For an example that fetches widget data on the server: with scripts off nothing in the page
 * can fetch, so what a tile shows is what the server put in the HTML.
 */
async function dataInHtml(browser, url) {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    const requests = [];
    page.on('request', (request) => requests.push(request));
    await page.goto(url);
    assert.match(
      await text(tile(page, 'Revenue')),
      MONEY,
      "the server's HTML has no revenue: the Revenue tile wasn't rendered with its data",
    );
    assert.ok(
      (await tile(page, 'Top products').getByRole('listitem').count()) > 0,
      "the server's HTML lists no product in Top products",
    );
    assert.doesNotMatch(
      await text(tile(page, 'Items sold per day')),
      /Loading/,
      "the chart tile says Loading in the server's HTML",
    );
    for (const name of ['Revenue', 'Items sold per day', 'Top products']) {
      // The tile's body carries the attribute, not the <article>.
      const busy = await tile(page, name)
        .locator('[aria-busy]')
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-busy')));
      assert.deepEqual(busy, ['false'], `the ${name} tile is marked busy in the server's HTML`);
    }
    const asked = requests.filter(forData).map(sent);
    assert.equal(asked.length, 0, `a page with scripts off asked for data: ${asked.join(', ')}`);
  } finally {
    await context.close();
  }
}

/**
 * For an example that fetches widget data on the server: once the page's requests have
 * finished, none of them from index `from` on was for data. `when` ends the failure's sentence.
 */
async function noDataRequest(requests, open, from, when) {
  await quiet(open, 'its requests are counted');
  const asked = requests.slice(from).filter(forData).map(sent);
  assert.equal(
    asked.length,
    0,
    `the page asked for data ${when}, though the server sent it with the page: ${asked.join(', ')}`,
  );
}

/**
 * For an example that fetches widget data on the server: the page, and every answer to a GET its
 * scripts made, says no shared cache may keep it. Each can hold this user's numbers. Scripts,
 * styles and images are the same for everyone and aren't looked at, nor is the answer to a POST,
 * which a cache doesn't keep unless the answer asks it to.
 */
function notForSharedCaches(responses) {
  for (const response of responses) {
    const request = response.request();
    if (request.method() !== 'GET') continue;
    if (!['document', 'fetch', 'xhr'].includes(request.resourceType())) continue;
    const header = response.headers()['cache-control'] ?? '(none)';
    assert.match(
      header,
      /\b(no-store|private)\b/,
      `${sent(request)} answered with Cache-Control: ${header}. ` +
        "It can hold the user's data, so it needs `private` or `no-store`.",
    );
  }
}

/** A request sent by hand, outside the page, the way someone with curl would. */
async function send(url, method, pathname, body, type = 'application/json') {
  const response = await fetch(url + pathname, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': type },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  });
  const content = await response.text();
  let json;
  try {
    json = JSON.parse(content);
  } catch {
    // Not JSON: `json` stays undefined.
  }
  return { status: response.status, text: content, json, headers: response.headers };
}

/** Sends a request that must be refused with `status` and a JSON body that says why. */
async function refused(url, status, method, pathname, body, type) {
  const answer = await send(url, method, pathname, body, type);
  const what = `${method} ${pathname}`;
  assert.equal(answer.status, status, `${what} answered ${answer.status}: ${answer.text}`);
  assert.equal(typeof answer.json?.error, 'string', `${what} has no "error" text: ${answer.text}`);
  return answer.json;
}

/**
 * The body of a GET whose path goes out exactly as written. `fetch` would tidy `..` away. With
 * `host`, that is the `Host` header, which `fetch` doesn't let a caller set.
 */
const getAsWritten = (url, pathname, host) =>
  new Promise((resolve, reject) => {
    const { hostname, port } = new URL(url);
    const asWritten = host !== undefined && { setHost: false, headers: { host } };
    request({ hostname, port, path: pathname, ...asWritten }, (response) => {
      let content = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => (content += chunk));
      response.on('end', () => resolve(content));
    })
      .on('error', reject)
      .end();
  });

const savedTitle = async (file) => JSON.parse(await readFile(file, 'utf8')).title;

const TITLE_SENT = '"title":"Smoke test"';
// TanStack Start sends a server function's argument as seroval's JSON form, not as plain JSON:
// keys and values travel apart, and every value is a node. This is the title's node.
const TITLE_NODE = '{"t":1,"s":"Smoke test"}';
const SEROVAL_ESCAPES = {
  '\\': '\\\\',
  '"': '\\"',
  '\n': '\\n',
  '\r': '\\r',
  '\b': '\\b',
  '\t': '\\t',
  '\f': '\\f',
  '<': '\\x3C',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

/**
 * JSON text as the seroval node a TanStack Start page would send for that value. Text that
 * isn't JSON is returned as it is, so the body it lands in isn't valid either.
 */
export function serovalNode(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return text;
  }
  // Ids only have to differ from the ones the page used. A dashboard never has a million nodes.
  let id = 1_000_000;
  // seroval escapes text, object keys included, its own way before JSON does.
  const escaped = (string) =>
    string.replace(/[\\"\n\r\b\t\f<\u2028\u2029]/g, (character) => SEROVAL_ESCAPES[character]);
  const node = (item) => {
    if (item === null) return { t: 2, s: 0 };
    if (item === true) return { t: 2, s: 2 };
    if (item === false) return { t: 2, s: 3 };
    // JSON has no text for these three, but JSON.parse makes them from `-0` and `1e400`.
    if (Object.is(item, -0)) return { t: 2, s: 4 };
    if (item === Infinity) return { t: 2, s: 5 };
    if (item === -Infinity) return { t: 2, s: 6 };
    if (typeof item === 'number') return { t: 0, s: item };
    if (typeof item === 'string') return { t: 1, s: escaped(item) };
    if (Array.isArray(item)) return { t: 9, i: id++, a: item.map(node), o: 0 };
    const keys = Object.keys(item);
    return {
      t: 10,
      i: id++,
      p: { k: keys.map(escaped), v: keys.map((key) => node(item[key])) },
      o: 0,
    };
  };
  return JSON.stringify(node(value));
}

const NOT_REPLAYED = ['host', 'origin', 'referer', 'content-length', 'cookie', 'connection'];

/**
 * Sends the page's own save again, by hand, to `url`, with `title` (JSON text) where the title
 * was. Resolves to the status, or 0 when the server hangs up. The body is in the framework's
 * own encoding, which this test doesn't know, so the server may not read `title` as plain JSON:
 * React takes a string that starts with `$` as an escape. TanStack Start sends seroval's form,
 * and `serovalNode` writes the new title in it. The request goes to the address the page used,
 * query string included: React Router's `?index` is what picks the page's action.
 */
async function replay(url, save, title) {
  const headers = Object.fromEntries(
    Object.entries(save.headers).filter(([name]) => !NOT_REPLAYED.includes(name)),
  );
  try {
    const response = await fetch(url + save.pathname + save.search, {
      method: save.method,
      headers: { ...headers, origin: url, connection: 'close' },
      // A function, so a `$` in the title isn't read as a replacement pattern.
      body: save.seroval
        ? save.body.replace(TITLE_NODE, () => serovalNode(title))
        : save.body.replace(TITLE_SENT, () => `"title":${title}`),
    });
    await response.text();
    return response.status;
  } catch {
    // The server hung up, which is one way to refuse.
    return 0;
  }
}

/**
 * The dashboard checks for an example that saves through its framework's own server call (a
 * server action, a server function, a route's action), which has no address of its own to send
 * a hand-written body to.
 */
async function dashboardReplayed({ page, url, step, open, dashboardFile, save }) {
  assert.equal(await savedTitle(dashboardFile), 'Smoke test');
  const before = await readFile(dashboardFile, 'utf8');

  step('a save sent again by hand is checked like any other');
  // First prove a replay reaches the server's save: a valid one is written.
  const reached = await replay(url, save, '"Replayed"');
  assert.ok(reached < 400, `a valid save sent again by hand answered ${reached}`);
  assert.equal(await savedTitle(dashboardFile), 'Replayed');
  await writeFile(dashboardFile, before);
  // The status isn't checked: a framework answers a refusal its own way. The file is.
  for (const [what, title] of [
    ['a title that is a number', '7'],
    ['a title of 300,000 characters', JSON.stringify('x'.repeat(300_000))],
    ['a body of 2 MB', JSON.stringify('x'.repeat(2_000_000))],
    ["a body that isn't valid JSON", '"Not closed'],
  ]) {
    const status = await replay(url, save, title);
    assert.equal(
      await readFile(dashboardFile, 'utf8'),
      before,
      `a save with ${what} changed the saved file (it answered ${status})`,
    );
  }

  step('a save is never lost');
  // Ten saves at the same moment: each is written whole, and the file is one of them.
  const saves = await Promise.all(
    Array.from({ length: 10 }, (_, index) => replay(url, save, `"Save ${index}"`)),
  );
  assert.ok(
    saves.every((status) => status > 0 && status < 400),
    `ten saves at once answered ${saves.join(', ')}`,
  );
  assert.match(await savedTitle(dashboardFile), /^Save \d$/);
  await writeFile(dashboardFile, before);

  // Property-based, in the style of packages/core/src/properties.test.ts: fast-check makes up
  // the title, so the save sees values nobody thought to write by hand.
  step('no request body breaks the server');
  await fc.assert(
    fc.asyncProperty(fc.jsonValue(), async (title) => {
      await replay(url, save, JSON.stringify(title));
      // Saved or refused, the file is still JSON whose title is text. Or it has no title, which
      // is valid: React reads a title that starts with `$u` as `undefined` (see replay).
      const saved = await savedTitle(dashboardFile);
      assert.ok(
        ['string', 'undefined'].includes(typeof saved),
        `the saved title is now ${JSON.stringify(saved)}`,
      );
    }),
    { numRuns: 50 },
  );
  // The app's own loadDashboard is the judge of what is in the file now: the page shows it,
  // with no notice. The title may be empty by now, so the tiles are what to wait for.
  await quiet(open, 'the reload');
  await page.reload();
  await until(
    async () => (await page.getByRole('article').count()) === 4,
    'four tiles after the saves sent by hand',
  );
  assert.equal(
    await page.getByRole('status').filter({ hasText: "couldn't be read" }).count(),
    0,
    "what the server saved can't be read back",
  );
  await quiet(open, 'the saved file is put back');
  await writeFile(dashboardFile, before);
}

/** The dashboard checks for an example that saves with `PUT /api/dashboard`. */
async function dashboardOverHttp({ url, step, dashboardFile }) {
  const invalid = await refused(url, 422, 'PUT', '/api/dashboard', {});
  assert.ok(invalid.issues?.length > 0, 'a refused dashboard comes with no issues');
  await refused(url, 400, 'PUT', '/api/dashboard', DAMAGED);
  await refused(url, 413, 'PUT', '/api/dashboard', JSON.stringify('x'.repeat(300_000)));
  await refused(url, 415, 'PUT', '/api/dashboard', '{}', 'text/plain');
  const wrongMethod = await send(url, 'DELETE', '/api/dashboard');
  assert.equal(wrongMethod.status, 405, `DELETE /api/dashboard answered ${wrongMethod.status}`);
  assert.ok(wrongMethod.headers.get('allow'), 'a 405 has no Allow header');
  assert.equal(await savedTitle(dashboardFile), 'Smoke test');
  const before = await readFile(dashboardFile, 'utf8');

  step('a save is never lost');
  // Small enough to send, but the file is indented and would be over the limit for reading it
  // back. The server has to refuse it or be able to read it: not accept it and then lose it.
  const large = { version: 2, title: 'Large', layout: { lg: [] }, widgets: [] };
  for (let index = 0; index < 2000; index++) {
    large.layout.lg.push({ i: `w${index}`, x: 0, y: index * 2, w: 2, h: 2 });
    large.widgets.push({ id: `w${index}`, type: 'kpi', queries: [] });
  }
  const largeSave = await send(url, 'PUT', '/api/dashboard', large);
  assert.ok([204, 413].includes(largeSave.status), `a large save answered ${largeSave.status}`);
  const afterLarge = (await send(url, 'GET', '/api/dashboard')).json;
  assert.equal(afterLarge.problem, false, "a large dashboard was saved but can't be read back");
  assert.equal(afterLarge.dashboard.title, largeSave.status === 204 ? 'Large' : 'Smoke test');

  // Ten saves at the same moment: each is written whole, and the file is one of them.
  const saves = await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      send(url, 'PUT', '/api/dashboard', { ...afterLarge.dashboard, title: `Save ${index}` }),
    ),
  );
  assert.deepEqual(
    saves.map((save) => save.status),
    Array(10).fill(204),
  );
  const afterSaves = (await send(url, 'GET', '/api/dashboard')).json;
  assert.equal(afterSaves.problem, false, 'saves at the same moment damaged the file');
  assert.match(afterSaves.dashboard.title, /^Save \d$/);
  await writeFile(dashboardFile, before);

  // Property-based, in the style of packages/core/src/properties.test.ts: fast-check makes up
  // the input, so the endpoints see shapes nobody thought to write by hand.
  step('no request body breaks the server');
  const nearlyADashboard = fc.record(
    {
      version: fc.constantFrom(1, 2, 3, '2'),
      title: fc.oneof(fc.string(), fc.integer()),
      layout: fc.record({ lg: fc.constantFrom([], [{ i: 'a', x: 0, y: 0, w: 2, h: 2 }], 'none') }),
      widgets: fc.constantFrom([], [{ id: 'a', type: 'kpi', queries: [] }], [{ id: 1 }]),
    },
    { requiredKeys: [] },
  );
  await fc.assert(
    fc.asyncProperty(fc.oneof(fc.jsonValue(), nearlyADashboard), async (body) => {
      const answer = await send(url, 'PUT', '/api/dashboard', JSON.stringify(body));
      assert.ok([204, 422].includes(answer.status), `PUT answered ${answer.status}`);
      if (answer.status === 204) {
        const saved = await send(url, 'GET', '/api/dashboard');
        assert.equal(saved.json.problem, false, 'a dashboard the server saved came back damaged');
      }
    }),
    { numRuns: 50 },
  );
  await writeFile(dashboardFile, before);
}

/**
 * Presses Tab until `button` has focus. A click on the page heading first puts the starting
 * point for Tab at the top of the page.
 */
async function tabTo(page, button) {
  await page.getByRole('heading', { level: 1 }).click();
  for (let presses = 0; ; presses++) {
    if (await button.evaluate((node) => node === node.ownerDocument.activeElement)) return;
    assert.ok(presses < 30, 'Tab was pressed 30 times without reaching the button');
    await page.keyboard.press('Tab');
  }
}

const BOX = ['padding', 'height', 'border-radius', 'background-color'];

/**
 * How the dashboard's own headings and buttons look, in view mode, while hovered or focused,
 * in edit mode and in the wizard. With `audit`, also every element the page's CSS would still
 * reach in each of those, and in the Edit filters and settings dialogs. Ends in view mode.
 */
async function dashboardLook(page, audit) {
  const look = { unmarked: new Set() };
  const collect = async () => {
    if (audit) for (const found of await unmarked(page)) look.unmarked.add(found);
  };
  const title = page.getByRole('heading', { level: 2, name: 'Store overview' });
  const edit = page.getByRole('button', { name: 'Edit', exact: true });
  look.title = await computed(title, ['font-size', 'margin', 'height']);
  look.edit = await computed(edit, BOX);
  look.offset = (await middle(title)) - (await middle(edit));
  await edit.hover();
  look.hover = await computed(edit, ['border-color', 'background-color']);
  await page.mouse.move(0, 0);
  await tabTo(page, edit);
  look.focus = await computed(edit, ['outline-style', 'box-shadow']);
  await collect();

  await edit.click();
  const save = page.getByRole('button', { name: 'Save', exact: true });
  look.save = await computed(save, BOX);
  await collect();
  await page.getByRole('button', { name: 'Add widget', exact: true }).click();
  const wizard = page.getByRole('dialog', { name: 'Add a widget' });
  look.wizard = await computed(wizard.getByRole('heading', { level: 2 }), ['font-size']);
  look.next = await computed(wizard.getByRole('button', { name: 'Next', exact: true }), BOX);
  await collect();
  await wizard.getByRole('button', { name: 'Cancel', exact: true }).click();
  await wizard.waitFor({ state: 'hidden' });
  for (const name of ['Edit filters', 'Dashboard settings']) {
    await page.getByRole('button', { name, exact: true }).click();
    const dialog = page.getByRole('dialog', { name });
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).waitFor();
    await collect();
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
  }
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await edit.waitFor();
  return look;
}

/**
 * Adds the Vite starter's element rules (`h2 {}`, `button {}`, `button:hover {}`) to the page.
 * tileloom's own elements look as they did without them; a button the host puts in a tile
 * keeps the host's rule. The rules and the button are taken out again at the end.
 */
async function hostElementCss(page) {
  const before = await dashboardLook(page, false);
  assert.ok(
    Math.abs(before.offset) <= 1,
    `the title's centre is ${before.offset}px off the Edit button's`,
  );
  const style = await page.addStyleTag({ path: VITE_STARTER_CSS });
  const after = await dashboardLook(page, true);
  const { unmarked: found, ...looks } = after;
  for (const [what, value] of Object.entries(looks)) {
    if (what === 'offset') continue;
    assert.deepEqual(value, before[what], `the page's CSS changed the dashboard's ${what}`);
  }
  assert.ok(Math.abs(after.offset) <= 1, `the title's centre is ${after.offset}px off Edit's`);
  assert.equal(after.focus['outline-style'], 'none', 'a focused button shows two rings');
  assert.notEqual(after.focus['box-shadow'], 'none', 'a focused button shows no ring');
  assert.deepEqual([...found], [], "elements tileloom draws that the page's CSS still reaches");

  // Host content in a tile keeps the host's styles.
  const host = await tile(page, 'Revenue')
    .locator('[aria-busy]')
    .evaluateHandle((body) => {
      const button = body.ownerDocument.createElement('button');
      // `rtl:text-right` contains "tl:" but is the host's own class, not tileloom's.
      button.className = 'host-btn rtl:text-right';
      button.dataset.host = '';
      button.textContent = 'Host';
      return body.appendChild(button);
    });
  const padding = await host.evaluate(
    (node) => node.ownerDocument.defaultView.getComputedStyle(node).padding,
  );
  assert.equal(padding, '2px 30px', "the page's CSS no longer reaches a button the host added");
  await host.evaluate((node) => node.remove());
  await style.evaluate((node) => node.remove());
}

/**
 * The first Edit downloads react-grid-layout's drag-and-resize grid, which takes over from the
 * CSS grid of view mode, and every tile keeps what it holds: something typed and not sent, where
 * a list is scrolled to, its data (decision 197). Starts and ends in view mode.
 */
async function firstEdit({ page, requests, responses, open }) {
  const drag = /react-draggable/;
  const scripts = async (list) => {
    const found = [];
    for (const response of list) {
      if (response.request().resourceType() !== 'script') continue;
      if (drag.test(await response.text())) found.push(response.url());
    }
    return found;
  };
  await quiet(open, 'the first Edit');
  assert.deepEqual(await scripts(responses), [], 'view mode downloaded the drag code');

  const quantity = tile(page, 'Log a sale').getByLabel(/^Quantity/);
  await quantity.fill('7');
  // The list is short. Made lower than its rows, it scrolls like a long one.
  const style = await page.addStyleTag({
    content:
      '[data-tl-widget="products"] [aria-busy] .tl\\:overflow-auto { height: 90px !important }',
  });
  const list = tile(page, 'Top products').locator('[aria-busy] .tl\\:overflow-auto');
  const scrolledTo = await list.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
    return node.scrollTop;
  });
  assert.ok(scrolledTo > 0, "the Top products list doesn't scroll");
  const viewed = await tilesDrawn(page);
  const fromRequest = requests.length;
  const fromResponse = responses.length;

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Move Revenue', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).waitFor();
  assert.ok(
    await page.evaluate(() => document.activeElement.textContent === 'Cancel'),
    'Edit left focus elsewhere than on Cancel',
  );
  await quiet(open, 'counting what the first Edit asked for');
  const grid = await scripts(responses.slice(fromResponse));
  assert.equal(grid.length, 1, `the first Edit downloaded the drag code ${grid.length} times`);
  const asked = requests.slice(fromRequest).filter(forData).map(sent);
  assert.deepEqual(asked, [], `the first Edit fetched data again: ${asked.join(', ')}`);
  assert.equal(await quantity.inputValue(), '7', 'the first Edit lost what was typed');
  const scrolled = await list.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const rows = [...node.querySelectorAll('[role="listitem"], li')].filter((row) => {
      const { top, bottom } = row.getBoundingClientRect();
      return bottom > box.top && top < box.bottom;
    });
    return { top: node.scrollTop, rows: rows.length };
  });
  assert.ok(Math.abs(scrolled.top - scrolledTo) <= 1, `the list scrolled to ${scrolled.top}`);
  assert.ok(scrolled.rows > 0, 'the scrolled list shows no rows');
  // Only the toolbar's height may move the tiles down.
  const edited = await tilesDrawn(page);
  samePlaces(edited.tiles, viewed.tiles, 'at the first Edit', ['x', 'width', 'height']);
  const shift = edited.tiles[0].y - viewed.tiles[0].y;
  for (const [index, after] of edited.tiles.entries()) {
    const moved = after.y - viewed.tiles[index].y - shift;
    assert.ok(Math.abs(moved) <= 1, `at the first Edit: ${after.id} moved ${moved}px down`);
  }

  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  const edit = page.getByRole('button', { name: 'Edit', exact: true });
  await edit.waitFor();
  assert.ok(
    await edit.evaluate((node) => node === node.ownerDocument.activeElement),
    'Cancel left focus elsewhere than on Edit',
  );
  assert.equal(await quantity.inputValue(), '7', 'Cancel lost what was typed');
  await quantity.fill('');
  await style.evaluate((node) => node.remove());
}

// The ways a page can be right to left, and what the tiles have to read as. `html` and `body`
// are the attributes those elements get; `body` stands for any element around the dashboard.
const DIRECTIONS = [
  ['<html lang="en" dir="rtl">', { html: { lang: 'en', dir: 'rtl' } }, 'rtl'],
  ['<html dir="rtl"> without lang', { html: { dir: 'rtl' } }, 'rtl'],
  ['dir="rtl" on an element around it', { html: { lang: 'en' }, body: { dir: 'rtl' } }, 'rtl'],
  [
    'a left-to-right part of an Arabic page',
    { html: { lang: 'ar', dir: 'rtl' }, body: { dir: 'ltr' } },
    'ltr',
  ],
];

/** The page's HTML with `attributes` on its `<html>` and `<body>` instead of their own lang and dir. */
function withDirection(html, attributes) {
  let result = html;
  for (const [element, set] of Object.entries(attributes)) {
    result = result.replace(new RegExp(`<${element}\\b([^>]*)>`), (_, own) => {
      const kept = own.replace(/\s(?:lang|dir)="[^"]*"/g, '');
      const added = Object.entries(set).map(([name, value]) => ` ${name}="${value}"`);
      return `<${element}${kept}${added.join('')}>`;
    });
  }
  return result;
}

/**
 * The tiles of view mode read in the page's direction from the first paint, however the page
 * sets it, and sit where they do in a left-to-right page, with no sideways scroll. Each page
 * is a new one at 360px and 1280px wide; with scripts off too when the server sends the tiles.
 * Fixed for Vite 8, whose Lightning CSS turns `:dir(rtl)` into a list of languages (decision
 * 197).
 */
async function rightToLeft({ page, url, prefetches }) {
  const browser = page.context().browser();
  const draw = async (width, attributes, scripts) => {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      javaScriptEnabled: scripts,
    });
    const problems = [];
    try {
      const shown = await context.newPage();
      shown.on('pageerror', (error) => problems.push(error.message));
      shown.on('console', (message) => {
        if (['error', 'warning'].includes(message.type())) problems.push(message.text());
      });
      await shown.route('**/*', async (route) => {
        if (!attributes || route.request().resourceType() !== 'document') return route.continue();
        const response = await route.fetch();
        return route.fulfill({ response, body: withDirection(await response.text(), attributes) });
      });
      // The tiles' directions in the first frame that has them, before it is painted.
      await shown.addInitScript(() => {
        const look = () => {
          const tiles = document.querySelectorAll('[data-tl-widget]');
          if (tiles.length === 0) return requestAnimationFrame(look);
          window.firstPaint = [...tiles].map((node) => getComputedStyle(node).direction);
        };
        requestAnimationFrame(look);
      });
      await shown.goto(url);
      if (scripts) await dataShown(shown);
      else await tile(shown, 'Revenue').waitFor();
      const drawn = await tilesDrawn(shown);
      const firstPaint = scripts ? await shown.evaluate(() => window.firstPaint) : undefined;
      // Let the requests of the page finish before it goes.
      await shown.waitForLoadState('networkidle');
      return { ...drawn, firstPaint, problems };
    } finally {
      await context.close();
    }
  };
  for (const scripts of prefetches ? [true, false] : [true]) {
    for (const width of [360, 1280]) {
      const ltr = await draw(width, undefined, scripts);
      for (const [name, attributes, expected] of DIRECTIONS) {
        const where = `${name}, ${width}px wide${scripts ? '' : ', scripts off'}`;
        const drawn = await draw(width, attributes, scripts);
        assert.deepEqual(drawn.problems, [], `${where}: the page reported problems`);
        const directions = drawn.tiles.map((found) => found.dir);
        assert.deepEqual(
          directions,
          directions.map(() => expected),
          `${where}: tiles' direction`,
        );
        if (scripts) {
          assert.deepEqual(
            drawn.firstPaint,
            directions.map(() => expected),
            `${where}: tiles' direction at the first paint`,
          );
        }
        assert.equal(drawn.sideways, false, `${where}: the page scrolls sideways`);
        samePlaces(drawn.tiles, ltr.tiles, where);
      }
    }
  }
}

/**
 * A page served without its server, as `vite preview` and static hosts serve it: every /api/
 * address is answered with the page's own HTML, a 200. The page has to say its server isn't
 * running, and reports the error it got as exactly one console error, which is taken out of
 * `problems` so that anything else still fails the pass. Then Try again, pressed with the
 * keyboard, keeps focus while it retries and after it fails again, and once the server answers,
 * focus goes to the page's heading.
 */
async function htmlAnswer({ page, url, open, problems, step }) {
  const name = step("an HTML answer from /api/ says the server isn't running");
  const html = await getAsWritten(url, '/');
  const addresses = '**/api/{session,dashboard}';
  // The answers wait for `held`, so the test can look at the page while Try again retries.
  let held = Promise.resolve();
  await page.route(addresses, async (route) => {
    await held;
    await route.fulfill({ status: 200, contentType: 'text/html', body: html });
  });
  await quiet(open, 'the reload without a server');
  await page.reload();
  const alert = page.getByRole('alert');
  await alert.filter({ hasText: "Is the example's server running?" }).waitFor();
  assert.equal(
    await alert.filter({ hasText: "This dashboard couldn't be loaded." }).count(),
    0,
    "an HTML answer was taken for a dashboard: tileloom says it couldn't be loaded",
  );
  // Chromium adds the error's stack, one "    at" line per call, after its first line.
  const expected = 'console error: ApiError: The server answered 200 with text/html, not JSON.';
  const isExpected = (reported) => {
    const [first, ...rest] = reported.slice(0, -` during "${name}"`.length).split('\n');
    return (
      reported.endsWith(` during "${name}"`) &&
      first === expected &&
      rest.every((line) => line.startsWith('    at '))
    );
  };
  const takeExpected = async () => {
    const index = await until(
      () => problems.findIndex(isExpected) + 1,
      () => `the console error "${expected}". Reported:\n${problems.join('\n') || '(none)'}`,
    );
    problems.splice(index - 1, 1);
  };
  await takeExpected();

  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  const focused = (locator) =>
    locator.evaluate((node) => node === node.ownerDocument.activeElement);
  let release;
  held = new Promise((resolve) => (release = resolve));
  await retry.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('status').filter({ hasText: 'Loading the dashboard…' }).waitFor();
  assert.ok(await focused(retry), 'Try again lost focus while it retries');
  assert.equal(
    await retry.getAttribute('aria-disabled'),
    'true',
    'Try again is not aria-disabled while it retries',
  );
  release();
  await alert.filter({ hasText: "Is the example's server running?" }).waitFor();
  assert.ok(await focused(retry), 'Try again lost focus when the retry failed');
  assert.equal(
    await retry.getAttribute('aria-disabled'),
    null,
    'Try again is still aria-disabled after the retry failed',
  );
  await takeExpected();

  await page.unroute(addresses);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Edit', exact: true }).waitFor();
  assert.ok(
    await focused(page.getByRole('heading', { level: 1 })),
    "focus isn't on the page's heading after Try again worked",
  );
  await quiet(open, 'the next navigation');
}

async function manager({
  page,
  url,
  step,
  responses,
  requests,
  open,
  problems,
  dashboardFile,
  recorded,
  prefetches,
}) {
  step('the starter dashboard opens');
  await dashboardShown(page, 'Store overview');
  await page.getByText('Signed in as Demo Manager').waitFor();
  // The page's own styles are for the page: its header rule must not reach a tile's header.
  const margin = await tile(page, 'Revenue')
    .locator('header')
    .evaluate((header) => header.ownerDocument.defaultView.getComputedStyle(header).marginBottom);
  assert.equal(margin, '0px', "the page's CSS moved a tile's header");

  step('the tiles show data from the server');
  await dataShown(page);
  const first = await text(tile(page, 'Top products').getByRole('listitem').first());
  assert.match(first, /Flat white/);
  if (prefetches) await noDataRequest(requests, open, 0, 'on the first load');
  else {
    assert.ok(
      responses.some((r) => r.status() === 200 && r.url().includes('/api/stores/harbor/revenue')),
      'the page never asked the server for revenue',
    );
  }

  step('a filter changes the data');
  const revenue = () => text(tile(page, 'Revenue'));
  const all = await revenue();
  const category = page.getByRole('combobox', { name: 'Category', exact: true });
  await Promise.all([
    page.waitForResponse((r) => r.status() === 200 && r.url().includes('category=food')),
    category.selectOption({ label: 'Food' }),
  ]);
  await until(async () => (await revenue()) !== all, 'revenue to change with the filter');
  await until(async () => {
    const products = await text(tile(page, 'Top products'));
    return products.includes('Croissant') && !products.includes('Flat white');
  }, 'Top products to list food only');
  await category.selectOption({ label: 'All products' });
  await until(async () => (await revenue()) === all, 'revenue to go back');

  step('the form tile logs a sale');
  const form = tile(page, 'Log a sale');
  await form.getByLabel('Product').selectOption({ label: 'Bagel' });
  await form.getByLabel(/^Quantity/).fill('3');
  await Promise.all([
    page.waitForResponse(
      (r) =>
        r.status() === 201 &&
        r.request().method() === 'POST' &&
        r.url().endsWith('/api/stores/harbor/sales'),
    ),
    form.getByRole('button', { name: 'Log a sale' }).click(),
  ]);
  await until(async () => (await revenue()) !== all, 'revenue to include the sale');
  const withSale = await revenue();

  step("the first Edit keeps each tile's state");
  await firstEdit({ page, requests, responses, open });

  step("the page's element CSS doesn't reach the dashboard");
  await hostElementCss(page);

  step('Edit is reachable with the keyboard');
  const edit = page.getByRole('button', { name: 'Edit', exact: true });
  await tabTo(page, edit);
  await page.keyboard.press('Enter');
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await save.waitFor();

  step("the page's text-align doesn't reach the dashboard's text");
  // The Vite starter centers everything in #root. The style is gone after the reload below.
  await page.addStyleTag({ content: 'body { text-align: center; }' });
  await page.getByRole('button', { name: 'Add widget', exact: true }).click();
  const wizard = page.getByRole('dialog', { name: 'Add a widget' });
  for (const [what, locator] of [
    ["the dashboard's title", page.getByRole('heading', { level: 2, name: 'Store overview' })],
    ["a tile's title", tile(page, 'Revenue').getByRole('heading', { level: 3 })],
    ["the KPI's value", tile(page, 'Revenue').getByText(MONEY).first()],
    ["the wizard's title", wizard.getByRole('heading', { level: 2 })],
    ["the wizard's first widget type", wizard.getByRole('radio').first().locator('xpath=..')],
  ]) {
    const align = await locator.evaluate(
      (node) => node.ownerDocument.defaultView.getComputedStyle(node).textAlign,
    );
    assert.equal(align, 'start', `${what} is aligned ${align} on a page that centers its text`);
  }
  await wizard.getByRole('button', { name: 'Cancel', exact: true }).click();
  await wizard.waitFor({ state: 'hidden' });

  step('an edit is saved and survives a reload');
  await page.getByRole('button', { name: 'Dashboard settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Dashboard settings' });
  await dialog.getByLabel('Title').fill('Smoke test');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  // The page's own save, whatever carries it: PUT /api/dashboard, a server action, a server
  // function, a route's action. It is the only request the page makes here that isn't a GET.
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.method() !== 'GET'),
    save.click(),
  ]);
  // Edit comes back once tileloom has been told the save worked.
  await edit.waitFor();
  // An answer is not the end of a request: the browser reports that separately, a moment later.
  await until(() => !open.has(request), 'the save request to finish');
  const failure = request.failure();
  if (failure) {
    // Seen with Chromium 153 when the page never read the answer's empty body.
    assert.fail(
      `The save was answered but the request then failed: ${failure.errorText ?? 'no reason given'}. ` +
        'Does the page read the body of every response, a 204 included?',
    );
  }
  assert.equal(await savedTitle(dashboardFile), 'Smoke test');
  const { pathname, search } = new URL(request.url());
  const sentSave = {
    method: request.method(),
    pathname,
    // React Router sends a save to /_root.data?index. Empty for the other examples.
    search,
    headers: request.headers(),
    body: request.postData() ?? '',
    overHttp: request.method() === 'PUT' && pathname === '/api/dashboard',
  };
  // Plain JSON, or seroval's form of it when the page didn't send the title as plain JSON.
  sentSave.seroval = !sentSave.body.includes(TITLE_SENT) && sentSave.body.includes(TITLE_NODE);
  assert.ok(
    sentSave.seroval || sentSave.body.includes(TITLE_SENT),
    `the save request carries neither ${TITLE_SENT} nor ${TITLE_NODE}`,
  );
  if (sentSave.overHttp) {
    const answered = (await request.response())?.status();
    assert.equal(answered, 204, `PUT /api/dashboard answered ${answered}`);
  }
  // The viewer pass sends this save again, as a user who may not save.
  recorded.save = sentSave;
  await quiet(open, 'the reload');
  const beforeReload = requests.length;
  await page.reload();
  await dashboardShown(page, 'Smoke test');
  await dataShown(page);
  // Whatever renders the page has to see the sale a route logged: the same memory, in an example.
  assert.equal(await revenue(), withSale, 'a logged sale was gone after a reload');
  if (prefetches) await noDataRequest(requests, open, beforeReload, 'after a reload');

  step('the server refuses bad requests');
  await refused(url, 403, 'GET', '/api/stores/oldtown/revenue');
  await refused(url, 404, 'GET', '/api/stores/nope/revenue');
  await refused(url, 400, 'GET', '/api/stores/harbor/revenue?from=yesterday');
  await refused(url, 400, 'GET', '/api/stores/harbor/revenue?from=2026-11-30&to=2026-11-01');
  await refused(url, 400, 'GET', '/api/stores/harbor/top-products?limit=999');
  const sales = '/api/stores/harbor/sales';
  const sale = await refused(url, 422, 'POST', sales, { product: 'Bagel', quantity: 0 });
  assert.ok(sale.fields?.quantity?.length > 0, 'a refused quantity comes with no field message');
  await refused(url, 422, 'POST', sales, { product: 'Unicorn', quantity: 1 });
  await refused(url, 403, 'POST', '/api/stores/oldtown/sales', { product: 'Bagel', quantity: 1 });
  await refused(url, 400, 'POST', sales, DAMAGED);
  await refused(url, 413, 'POST', sales, JSON.stringify('x'.repeat(8000)));
  await refused(url, 415, 'POST', sales, '{}', 'text/plain');
  const notAllowed = await send(url, 'DELETE', '/api/stores/harbor/revenue');
  assert.equal(notAllowed.status, 405, `DELETE on a read answered ${notAllowed.status}`);
  await refused(url, 404, 'GET', '/api/nope');
  for (const pathname of [
    '/..%2f..%2fpackage.json',
    '/%2e%2e/package.json',
    '/../package.json',
    '/package.json',
  ]) {
    assert.ok(
      !(await getAsWritten(url, pathname)).includes('"tileloom-example-'),
      `GET ${pathname} served a file from outside the built page`,
    );
  }
  // A `Host` header no address can be made from. However the server answers, the answer doesn't
  // say where its code is.
  for (const host of ['[', '']) {
    assert.doesNotMatch(
      await getAsWritten(url, '/', host),
      /node_modules|\bat .+:\d+:\d+/,
      `GET / with "Host: ${host}" was answered with a stack trace`,
    );
  }
  // The dashboard's own checks depend on how this example saves.
  if (sentSave.overHttp) await dashboardOverHttp({ url, step, dashboardFile });
  else {
    // The replay checks are the weaker ones. An example gets them only if it has no
    // PUT /api/dashboard: one whose page stopped using its own must fail here, not pass on less.
    const put = await send(url, 'PUT', '/api/dashboard', {});
    assert.ok(
      [404, 405].includes(put.status),
      `PUT /api/dashboard answered ${put.status}, but the page saved with ${sentSave.method} ${pathname}`,
    );
    await dashboardReplayed({ page, url, step, open, dashboardFile, save: sentSave });
  }

  step('no query string breaks the server');
  const value = (...valid) => fc.oneof(fc.string(), fc.constantFrom(...valid));
  await fc.assert(
    fc.asyncProperty(
      fc.record(
        {
          category: value('all', 'food', 'drinks'),
          from: value('2026-09-01', '2026-11-01', '0000-01-01'),
          to: value('2026-11-30', '2026-10-01', '9999-12-31'),
          limit: value('1', '6', '0', '1e400'),
        },
        { requiredKeys: [] },
      ),
      async (query) => {
        const search = new URLSearchParams(query);
        const answer = await send(url, 'GET', `/api/stores/harbor/top-products?${search}`);
        assert.ok([200, 400].includes(answer.status), `GET answered ${answer.status}`);
        if (answer.status === 200) assert.ok(Array.isArray(answer.json.products));
      },
    ),
    { numRuns: 50 },
  );
  assert.equal(await savedTitle(dashboardFile), 'Smoke test');

  // Only for a page that asks for its dashboard itself; one that gets it in the HTML can't.
  const asksForDashboard = requests.some(
    (r) => r.method() === 'GET' && new URL(r.url()).pathname === '/api/dashboard',
  );
  if (asksForDashboard) await htmlAnswer({ page, url, open, problems, step });
}

async function viewer({ page, url, step, requests, open, dashboardFile, recorded, prefetches }) {
  step('the saved dashboard outlived a restart');
  await dashboardShown(page, 'Smoke test');
  await page.getByText('Signed in as Demo Viewer').waitFor();
  await dataShown(page);
  if (prefetches) await noDataRequest(requests, open, 0, 'on the first load, as a viewer');

  step('a viewer gets no Edit button and no form');
  assert.equal(
    await page.getByRole('button', { name: 'Edit', exact: true }).count(),
    0,
    'a viewer was offered an Edit button',
  );
  await tile(page, 'Log a sale').getByText("Your account can't use this form.").waitFor();

  step('tiles follow a right-to-left page');
  await rightToLeft({ page, url, prefetches });

  step('the server refuses a viewer who asks by hand');
  const before = await readFile(dashboardFile, 'utf8');
  if (recorded.save.overHttp) {
    const { json } = await send(url, 'GET', '/api/dashboard');
    await refused(url, 403, 'PUT', '/api/dashboard', json.dashboard);
    // Permission is checked first, so a viewer learns nothing about the checks after it.
    await refused(url, 403, 'PUT', '/api/dashboard', DAMAGED);
  } else {
    // The manager's own save, sent again now that the server runs as a viewer: once as it was
    // but for the title, once invalid. The file is compared below, and an untouched file only
    // counts if the save was reached. Next.js answers 200 with the 403 inside; a replay it
    // turns away before the action runs (an unknown action id, say) gets a 4xx. A framework
    // that answers a refusal with a 4xx needs another proof of reach here. The status counts
    // only because this replay carries the recorded action id and wrote the file as a manager:
    // Next.js answers a POST without the id with the page, a 200, and never runs the action.
    // TanStack Start answers 200 with the 403 inside too; a replay that doesn't reach the
    // function gets a 403 from the CSRF check, a 405 or a 500, so a status below 400 means the
    // function ran. React Router answers 200 with the refusal inside too; a replay that misses
    // the action gets a 405 (no `?index`) or a 400 (the `Origin` check), so a status below 400
    // means the action ran.
    const answered = await replay(url, recorded.save, '"Replayed"');
    assert.ok(
      answered > 0 && answered < 400,
      `the manager's save sent again as a viewer answered ${answered}, so it may never have reached the save`,
    );
    await replay(url, recorded.save, '7');
  }
  await refused(url, 403, 'POST', '/api/stores/harbor/sales', { product: 'Bagel', quantity: 1 });
  assert.equal(await readFile(dashboardFile, 'utf8'), before);
}

async function damaged({ page, step, requests, open, dashboardFile, prefetches }) {
  step('a damaged file gives the starter dashboard and a notice');
  await dashboardShown(page, 'Store overview');
  await page.getByRole('status').filter({ hasText: "couldn't be read" }).waitFor();
  if (prefetches) await noDataRequest(requests, open, 0, 'on the first load of the starter');
  assert.equal(await readFile(dashboardFile, 'utf8'), DAMAGED);
}

const PASSES = [
  { name: 'manager', env: { DEMO_USER: 'manager' }, run: manager },
  { name: 'viewer', env: { DEMO_USER: 'viewer' }, run: viewer },
  { name: 'damaged file', env: { DEMO_USER: 'manager' }, file: DAMAGED, run: damaged },
];

/**
 * Runs the three passes against one example.
 *
 * - `start(env)` starts the built example and resolves to `{ url, stop, output }`.
 * - `log(pass)` is called as each pass begins.
 * - `dashboardFile` is where the example was told to save its dashboard (`DASHBOARD_FILE`).
 * - `screenshot` is where a picture of the page goes when a pass fails.
 * - `prefetches` says the example fetches widget data on the server. Every pass then requires
 *   the data in the server's HTML, no request to `/api/` while the page loads, and a
 *   `Cache-Control` of `private` or `no-store` on the page and on what its scripts got.
 */
export async function smoke({ start, log, dashboardFile, screenshot, prefetches = false }) {
  let browser;
  try {
    // CHROMIUM names a browser to use instead of Playwright's own, as in apps/crm/smoke.mjs.
    // Point it at a headless shell (chromium_headless_shell): full Chrome asks for /favicon.ico,
    // which the react-router example answers with an error that fails the run.
    browser = await chromium.launch(
      process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
    );
  } catch (error) {
    if (!String(error.message).includes("Executable doesn't exist")) throw error;
    throw new Error('No Chromium for Playwright. Run: pnpm exec playwright install chromium', {
      cause: error,
    });
  }
  try {
    // What the manager pass learns and a later pass needs: the page's own save request.
    const recorded = {};
    for (const pass of PASSES) {
      log(pass.name);
      if (pass.file !== undefined) {
        await mkdir(path.dirname(dashboardFile), { recursive: true });
        await writeFile(dashboardFile, pass.file);
      }
      const server = await start(pass.env);
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      let current = 'the page opens';
      const { problems, responses, requests, open } = watch(page, () => current);
      // Set when the failure text already lists `problems`, so they aren't printed twice.
      let listed = false;
      try {
        // First prove the detector works: a warning made on purpose has to be caught.
        await page.goto('about:blank');
        await page.evaluate(() => console.warn('canary'));
        await until(() => problems.length > 0, 'the canary warning to be noticed', 5000);
        problems.length = 0;
        requests.length = 0;

        if (prefetches) {
          current = "the server's HTML has the data";
          await dataInHtml(browser, server.url);
          current = 'the page opens';
        }
        await page.goto(server.url);
        await pass.run({
          page,
          url: server.url,
          dashboardFile,
          recorded,
          responses,
          requests,
          open,
          problems,
          prefetches,
          step: (name) => (current = name),
        });
        if (prefetches) {
          current = 'no shared cache may keep what the page was sent';
          notForSharedCaches(responses);
        }
        current = 'the browser reported nothing';
        if (problems.length > 0) {
          listed = true;
          assert.fail(
            `The page reported ${problems.length} ${problems.length === 1 ? 'problem' : 'problems'} ` +
              '(a failed request, a console error or warning, an uncaught error, or a response ' +
              `of 400 or more):\n${problems.join('\n')}`,
          );
        }
      } catch (error) {
        await page.screenshot({ path: screenshot, fullPage: true }).catch(() => {});
        throw new Error(
          [
            `Pass "${pass.name}", step "${current}": ${error.message}`,
            ...(listed ? [] : [`Browser messages:\n${problems.join('\n') || '(none)'}`]),
            `Server output, last lines:\n${server.output() || '(none)'}`,
            `Screenshot: ${screenshot}`,
          ].join('\n\n'),
          { cause: error },
        );
      } finally {
        await page.close();
        await server.stop();
      }
    }
  } finally {
    await browser.close();
  }
}
