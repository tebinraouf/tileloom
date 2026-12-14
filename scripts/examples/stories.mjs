// Measures the widgets' and the dashboard's Right to left stories in Chromium (decisions 195 and
// 197): where each sign, unit, label, arrow and tile is drawn, not just the text. jsdom lays
// nothing out, so this is the only test that can see `vs $55,210` drawn as `$55,210 vs`.
// test.mjs runs it after the examples, on a Storybook build:
//
//   node scripts/examples/test.mjs stories
//
// The functions passed to `page.evaluate` run in the page, where `helpers` defines `visual`,
// `box` and `numbers`.
/* global document, window, NodeFilter, getComputedStyle, visual, box, numbers */
import assert from 'node:assert/strict';
import path from 'node:path';

const ORIGIN = 'http://stories.test';

/**
 * Opens one story from the static Storybook build in `dir`, served from disk by Playwright,
 * and waits until its widgets have drawn.
 */
async function open(browser, dir, id, widgets) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await page.route(`${ORIGIN}/**`, (route) => {
    const file = path.join(dir, decodeURIComponent(new URL(route.request().url()).pathname));
    // Only files inside the build, whatever the path asks for.
    if (!file.startsWith(dir + path.sep)) return route.fulfill({ status: 404 });
    return route.fulfill({ path: file });
  });
  await page.goto(`${ORIGIN}/iframe.html?id=${id}&viewMode=story`);
  await page.waitForFunction(
    (selector) => {
      const found = document.querySelectorAll(selector);
      return found.length > 0 && [...found].every((node) => node.childElementCount > 0);
    },
    widgets,
    { timeout: 15_000 },
  );
  // ECharts animates for 300 ms; the KPI card's text is there at once.
  await page.waitForTimeout(800);
  return { page, problems };
}

/**
 * Runs in the page. Helpers that measure what is drawn: `visual(node)` is the node's text as
 * it reads from left to right on screen (one line), and `box(node)` its rectangle.
 */
function helpers() {
  const range = document.createRange();
  window.visual = (node) => {
    const chars = [];
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (text.parentElement.closest('.tl\\:sr-only')) continue;
      for (let i = 0; i < text.length; i++) {
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const { left, width } = range.getBoundingClientRect();
        // Direction marks draw nothing.
        if (width > 0) chars.push({ char: text.data[i], x: left + width / 2 });
      }
    }
    return chars
      .sort((a, b) => a.x - b.x)
      .map(({ char }) => char)
      .join('');
  };
  window.box = (node) => node.getBoundingClientRect();
  // The innermost `<bdi>`s: the numbers.
  window.numbers = (node) =>
    [...node.querySelectorAll('bdi')].filter((b) => !b.querySelector('bdi'));
}

/** The KPI card parts of one tile, by the dashboard's title and the tile's id. */
const KPI_PARTS = ({ dashboard, tile }) => {
  const section = document.querySelector(`section[aria-label="${dashboard}"]`);
  const card = section.querySelector(`[data-tl-widget="${tile}"] .tl\\:\\@container`);
  const [value, ...rest] = card.querySelectorAll(':scope > p, :scope > div > p');
  const change = rest.find((p) => p.querySelector('svg'));
  return {
    value: visual(value),
    amount: change && visual(numbers(change.firstElementChild)[0]),
    compared: change && visual(change.lastElementChild),
    target:
      card.querySelector(':scope > div > p') && visual(card.querySelector(':scope > div > p')),
    // Arrow left (negative) or right (positive) of the amount.
    arrowSide:
      change &&
      Math.sign(
        box(change.querySelector('svg')).left - box(numbers(change.firstElementChild)[0]).left,
      ),
  };
};

async function kpi(browser, dir, log) {
  log('KPI › Right to left');
  const { page, problems } = await open(browser, dir, 'widgets-kpi--right-to-left', '.tl-root p');
  await page.evaluate(helpers);
  const parts = (dashboard, tile) => page.evaluate(KPI_PARTS, { dashboard, tile });

  // Criterion 6, and English labels in a right-to-left page (once drawn as `$55,210 vs`).
  assert.deepEqual(await parts('English labels', 'revenue'), {
    value: '$61,930',
    amount: '+12.2%',
    compared: 'vs $55,210',
    target: '77% of $80,000',
    arrowSide: 1,
  });
  assert.deepEqual(await parts('English labels', 'errors'), {
    value: '42 errors',
    amount: '+40%',
    compared: 'vs 30 errors',
    target: null,
    arrowSide: 1,
  });
  const balance = await parts('English labels', 'balance');
  assert.equal(balance.value, '-1,200');
  assert.equal(balance.compared, 'vs -1,290');

  // Arabic labels with Latin digits: each number reads as it is, and sits after (left of) the
  // Arabic word before it.
  const arabic = await page.evaluate(() => {
    const section = document.querySelector('section[aria-label="Arabic labels, Latin digits"]');
    const tile = (id) => section.querySelector(`[data-tl-widget="${id}"] .tl\\:\\@container`);
    const lines = [...section.querySelectorAll('.tl\\:\\@container p')].filter((p) =>
      /مقابل|من/.test(p.textContent),
    );
    const order = (p) => {
      // The label's own words, and each number, from right to left on screen.
      const parts = [...numbers(p).map((b) => ({ text: b.textContent, x: box(b).left }))];
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (text.parentElement.closest('bdi:not(:has(bdi))') || !text.data.trim()) continue;
        if (text.parentElement.closest('.tl\\:sr-only')) continue;
        range.selectNodeContents(text);
        parts.push({ text: text.data.trim(), x: range.getBoundingClientRect().left });
      }
      return parts.sort((a, b) => b.x - a.x).map(({ text }) => text);
    };
    return {
      values: ['revenue', 'errors', 'balance'].map((id) =>
        numbers(tile(id)).map((b) => [b.textContent, visual(b)]),
      ),
      lines: lines.map((p) => order(p.querySelector('svg') ? p.lastElementChild : p)),
    };
  });
  for (const pairs of arabic.values) for (const [text, drawn] of pairs) assert.equal(drawn, text);
  assert.deepEqual(arabic.lines, [
    ['مقابل', '$55,210'],
    ['77%', 'من', '$80,000'],
    ['مقابل', '30 errors'],
    ['مقابل', '-1,290'],
    ['مقابل', '$55,210.00'],
  ]);

  // Criterion 8: ar-EG and he-IL numbers draw exactly as the Intl string does on its own in a
  // right-to-left paragraph. A number with the `errors` unit after it isn't an Intl string:
  // the unit stays right of the number (criterion 6). Criterion 7: the arrow is right of the
  // amount on every card.
  for (const dashboard of ['ar-EG', 'he-IL']) {
    const drawn = await page.evaluate((title) => {
      const section = document.querySelector(`section[aria-label="${title}"]`);
      return numbers(section).map((b) => {
        const alone = document.createElement('p');
        alone.dir = 'rtl';
        alone.textContent = b.textContent;
        document.body.append(alone);
        const pair = [visual(b), b.textContent.includes('errors') ? b.textContent : visual(alone)];
        alone.remove();
        return pair;
      });
    }, dashboard);
    assert.ok(drawn.length >= 10, `${dashboard}: only ${drawn.length} numbers`);
    for (const [inCard, alone] of drawn) assert.equal(inCard, alone, dashboard);
    for (const tile of ['revenue', 'errors', 'balance', 'narrow']) {
      assert.equal((await parts(dashboard, tile)).arrowSide, 1, `${dashboard} ${tile} arrow`);
    }
  }

  // Criterion 9: in the narrow tile the change line wraps and no number is split across
  // lines. No card is cut off at the bottom. (A value too wide for a narrow tile is a separate
  // roadmap item, the same in left-to-right pages.)
  const narrow = await page.evaluate(() =>
    [...document.querySelectorAll('[data-tl-widget="narrow"]')].map((tile) => {
      const change = [...tile.querySelectorAll('p')].find((p) => p.querySelector('svg'));
      return {
        wraps: box(change.lastElementChild).top > box(change.firstElementChild).bottom - 1,
        // A number drawn in several runs (CLDR's marks) has a rectangle per run, all on one line.
        split: numbers(tile).filter(
          (b) => new Set([...b.getClientRects()].map((r) => Math.round(r.top))).size !== 1,
        ).length,
      };
    }),
  );
  assert.equal(narrow.length, 4);
  for (const tile of narrow) assert.deepEqual(tile, { wraps: true, split: 0 });
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll('[data-tl-widget] .tl\\:overflow-auto')]
      .filter((body) => body.scrollHeight > body.clientHeight)
      .map((body) => body.closest('[data-tl-widget]').dataset.tlWidget),
  );
  assert.deepEqual(clipped, [], 'cards cut off');
  assert.deepEqual(problems, []);
  await page.close();

  // Criterion 7 in a left-to-right page: the arrow is left of the amount.
  const ltr = await open(browser, dir, 'widgets-kpi--cards', '.tl-root p');
  await ltr.page.evaluate(helpers);
  assert.deepEqual(
    await ltr.page.evaluate(KPI_PARTS, { dashboard: 'KPI cards', tile: 'revenue' }),
    {
      value: '$61,930',
      amount: '+12.2%',
      compared: 'vs $55,210',
      target: '77% of $80,000',
      arrowSide: -1,
    },
  );
  await ltr.page.close();
}

/**
 * Runs in the page. Each chart's plot (the box its split lines span), its legend items, and the
 * text it draws inside the plot's height, measured from its SVG.
 */
const CHARTS = () =>
  [...document.querySelectorAll('[_echarts_instance_]')].map((host) => {
    const rects = (selector) =>
      [...host.querySelectorAll(selector)].map((node) => ({
        node,
        ...node.getBoundingClientRect().toJSON(),
      }));
    const lines = rects('path').filter(
      (r) => (r.width === 0 && r.height > 50) || (r.height === 0 && r.width > 50),
    );
    const plot = {
      left: Math.min(...lines.map((r) => r.left)),
      right: Math.max(...lines.map((r) => r.right)),
      top: Math.min(...lines.map((r) => r.top)),
      bottom: Math.max(...lines.map((r) => r.bottom)),
    };
    const texts = rects('text');
    // The legend is the only thing drawn above the plot.
    const legendTexts = texts.filter((r) => r.bottom < plot.top - 4);
    const swatches = rects('path').filter(
      (r) => r.bottom < plot.top - 4 && r.height > 0 && r.height <= 5,
    );
    const legend = [...legendTexts, ...swatches];
    const inside = texts.filter(
      (r) => r.top + r.height / 2 > plot.top + 2 && r.top + r.height / 2 < plot.bottom - 2,
    );
    const overlaps = legend.some((a, i) =>
      legend.some(
        (b, j) =>
          i < j &&
          a.left < b.right - 1 &&
          b.left < a.right - 1 &&
          a.top < b.bottom &&
          b.top < a.bottom,
      ),
    );
    return {
      dir: host.getAttribute('dir'),
      tableDir: getComputedStyle(host.parentElement.querySelector('table')).direction,
      pageDir: getComputedStyle(host.parentElement).direction,
      legend: legend.length
        ? {
            left: Math.min(...legend.map((r) => r.left)) - plot.left,
            // From the grid's right edge (`grid.right` is 16 in cartesian.tsx), where the plot
            // ends unless ECharts pulls it in to fit the last x-axis label.
            right:
              Math.max(...legend.map((r) => r.right)) - (host.getBoundingClientRect().right - 16),
            swatchRightOfName: swatches[0].left >= legendTexts[0].right - 1,
            overlaps,
          }
        : null,
      // Text in the plot's height that isn't left of the plot: a y-axis label drawn over it.
      overPlot: inside.filter((r) => r.right > plot.left + 1).map((r) => r.node.textContent),
      negatives: texts
        .filter((r) => /^-\d/.test(r.node.textContent))
        .map((r) => [r.node.textContent, visual(r.node)]),
    };
  });

async function charts(browser, dir, log) {
  for (const [id, count] of [
    ['widgets-line-chart--right-to-left', 4],
    ['widgets-bar-chart--right-to-left', 6],
  ]) {
    log(id);
    const { page, problems } = await open(browser, dir, id, '[_echarts_instance_]');
    await page.evaluate(helpers);
    const found = await page.evaluate(CHARTS);
    assert.equal(found.length, count);
    for (const [index, chart] of found.entries()) {
      const where = `${id}, chart ${index + 1}`;
      // Criteria 10 and 11.
      assert.deepEqual(
        [chart.dir, chart.pageDir, chart.tableDir],
        ['ltr', 'rtl', 'rtl'],
        `${where}: directions`,
      );
      assert.deepEqual(chart.overPlot, [], `${where}: labels over the plot`);
      // Criterion 12: the legend ends at the grid's right edge, swatch right of its name.
      if (chart.legend) {
        assert.ok(
          Math.abs(chart.legend.right) <= 1,
          `${where}: legend ends ${chart.legend.right}px from the grid's right edge`,
        );
        assert.ok(chart.legend.swatchRightOfName, `${where}: swatch left of its name`);
        assert.ok(!chart.legend.overlaps, `${where}: legend items overlap`);
      }
      // Criterion 14, on the Latin-digit charts.
      for (const [text, drawn] of chart.negatives) {
        if (/^-[\d,.K]+$/.test(text)) assert.equal(drawn, text, `${where}: axis value`);
      }
    }
    assert.ok(
      found.some((chart) => chart.legend),
      `${id}: no legend found`,
    );
    assert.ok(
      found.some((chart) => chart.negatives.length),
      `${id}: no negative axis value`,
    );
    assert.deepEqual(problems, []);
    await page.close();
  }

  // Criteria 12 and 13 in a left-to-right page: the legend starts at the left, then moves to
  // the right when <html> turns right to left, and the axes stay where they are.
  log('Line chart › Lines, then dir="rtl" on <html>');
  const { page, problems } = await open(
    browser,
    dir,
    'widgets-line-chart--lines',
    '[_echarts_instance_]',
  );
  await page.evaluate(helpers);
  const before = (await page.evaluate(CHARTS)).filter((chart) => chart.legend);
  assert.ok(before.length > 0, 'no chart with a legend');
  for (const chart of before) {
    assert.ok(
      chart.legend.left <= 0,
      'the legend starts right of the plot in a left-to-right page',
    );
    assert.deepEqual(chart.overPlot, []);
  }
  await page.evaluate(() => (document.documentElement.dir = 'rtl'));
  await page.waitForTimeout(800);
  for (const chart of (await page.evaluate(CHARTS)).filter((c) => c.legend)) {
    assert.ok(
      Math.abs(chart.legend.right) <= 1,
      `after dir="rtl": legend ends ${chart.legend.right}px from the grid's right edge`,
    );
    assert.deepEqual(chart.overPlot, []);
  }
  assert.deepEqual(problems, []);
  await page.close();
}

/** Each tile's direction, and its rectangle measured from the dashboard's top left corner. */
const TILES = () => {
  const root = document.querySelector('.tl-root').getBoundingClientRect();
  return [...document.querySelectorAll('[data-tl-widget]')].map((node) => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return {
      id: node.dataset.tlWidget,
      dir: getComputedStyle(node).direction,
      x: x - root.x,
      y: y - root.y,
      width,
      height,
      sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
};

// The dashboard's own grid in view mode sets no direction, so the tiles take the page's,
// wherever it is set, and keep react-grid-layout's places (decision 197).
async function dashboard(browser, dir, log) {
  const tiles = async (id) => {
    const { page, problems } = await open(browser, dir, id, '[data-tl-widget] article');
    const found = {};
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(300);
      found[width] = await page.evaluate(TILES);
    }
    assert.deepEqual(problems, []);
    await page.close();
    return found;
  };
  log('Dashboard › Default');
  const ltr = await tiles('dashboard-view-mode--default');
  for (const [id, expected] of [
    ['dashboard-view-mode--right-to-left', 'rtl'],
    ['dashboard-view-mode--right-to-left-ltr-island', 'ltr'],
  ]) {
    log(id);
    const found = await tiles(id);
    for (const [width, drawn] of Object.entries(found)) {
      const where = `${id} at ${width}px`;
      assert.deepEqual(
        drawn.map((tile) => tile.dir),
        drawn.map(() => expected),
        `${where}: directions`,
      );
      assert.ok(!drawn.some((tile) => tile.sideways), `${where}: the page scrolls sideways`);
      for (const [index, tile] of drawn.entries()) {
        const before = ltr[width][index];
        assert.equal(tile.id, before.id);
        for (const key of ['x', 'y', 'width', 'height']) {
          assert.ok(
            Math.abs(tile[key] - before[key]) <= 1,
            `${where}: ${tile.id} ${key} is ${tile[key]}, ${before[key]} left to right`,
          );
        }
      }
    }
  }
}

/** Runs every check against the static Storybook build in `dir`. */
export async function rightToLeftStories({ browser, dir, log }) {
  await kpi(browser, path.resolve(dir), log);
  await charts(browser, path.resolve(dir), log);
  await dashboard(browser, path.resolve(dir), log);
}
