// Drives the built CRM in Chromium, as a manager and then as a viewer, with a million deals.
// Run `pnpm --filter crm build` first, then `pnpm --filter crm smoke`. It fails on any console
// error, hydration warning or failed step, and prints how long each step took.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { computed, middle, unmarked, VITE_STARTER_CSS } from '../../scripts/examples/host-css.mjs';

const PORT = 3170;
const base = `http://127.0.0.1:${PORT}`;
const folder = mkdtempSync(path.join(tmpdir(), 'tileloom-crm-'));

async function serve(role) {
  const server = spawn('pnpm', ['start'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      DEMO_USER: role,
      DASHBOARD_FILE: path.join(folder, 'pipeline.json'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    // Its own process group, so stopping it stops the server pnpm starts too.
    detached: true,
  });
  const log = [];
  server.stdout.on('data', (chunk) => log.push(String(chunk)));
  server.stderr.on('data', (chunk) => log.push(String(chunk)));
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base)).ok) return { server, log };
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`The CRM didn't start:\n${log.join('')}`);
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

async function run(role, steps) {
  const { server, log } = await serve(role);
  const browser = await chromium.launch(
    process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
  );
  const page = await (await browser.newContext()).newPage();
  const problems = [];
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  const start = Date.now();
  const step = (text) =>
    console.log(`${role.padEnd(8)}${String(Date.now() - start).padStart(6)} ms  ${text}`);
  try {
    await steps(page, step);
    check(problems.length === 0, `The browser reported:\n${problems.join('\n')}`);
    const serverErrors = log.join('').match(/^.*\b(Error|error)\b.*$/gm) ?? [];
    check(serverErrors.length === 0, `The server logged:\n${serverErrors.join('\n')}`);
  } finally {
    await browser.close();
    const exited = new Promise((resolve) => server.once('exit', resolve));
    process.kill(-server.pid, 'SIGTERM');
    await exited;
  }
}

/**
 * Adds the Vite starter's element rules (`h1 {}`, `button {}`, `a {}`) to the page and checks
 * that tileloom's own elements look as they did without them (decision 194). `parts` are
 * [name, locator] pairs, and `button` is hovered and focused with the keyboard. Every element
 * without a tl: class must be one the helper allows. `more` runs while the rules are on the
 * page; they are taken out again at the end.
 */
async function hostElementCss(page, parts, button, more = async () => {}) {
  const props = ['font-size', 'margin', 'height', 'padding', 'border-radius', 'background-color'];
  const look = async () => {
    // Away from the buttons, so none is hovered while it's read.
    await page.mouse.move(0, 0);
    const found = {};
    for (const [name, locator] of parts) found[name] = await computed(locator, [...props, 'color']);
    await button.hover();
    found.hover = await computed(button, ['border-color', 'background-color']);
    await page.mouse.move(0, 0);
    await button.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    found.focus = await computed(button, ['outline-style', 'box-shadow']);
    return found;
  };
  const before = await look();
  const style = await page.addStyleTag({ path: VITE_STARTER_CSS });
  const after = await look();
  for (const name of Object.keys(before)) {
    const [a, b] = [JSON.stringify(after[name]), JSON.stringify(before[name])];
    check(a === b, `the page's CSS changed the ${name}: ${a}, was ${b}`);
  }
  check(after.focus['outline-style'] === 'none', 'a focused button shows two rings');
  const found = await unmarked(page);
  check(found.length === 0, `the page's CSS still reaches: ${found.join(', ')}`);
  await more();
  await style.evaluate((node) => node.remove());
}

const total = (page) =>
  page
    .getByText(/ of [\d,]+$/)
    .first()
    .textContent();

await run('manager', async (page, step) => {
  const started = Date.now();
  await page.goto(`${base}/deals`);
  await page.locator('tbody tr').first().getByRole('link').first().waitFor({ timeout: 30_000 });
  check((await total(page)) === '1–25 of 1,000,000', `deals: ${await total(page)}`);
  const firstPage = Date.now() - started;
  step(`a million deals, first page in ${firstPage} ms (seeding included)`);

  // Browsers center a th whose parent's text-align is `start`, so the th must set it itself.
  await page.addStyleTag({ content: 'body { text-align: center; }' });
  const headers = await page
    .getByRole('columnheader')
    .evaluateAll((cells) => cells.map((cell) => getComputedStyle(cell).textAlign));
  check(
    headers.length > 0 && headers.every((align) => align === 'start'),
    `column headers are aligned ${headers.join(', ')} on a page that centers its text`,
  );
  step('column headers start-align on a page that centers its text');

  const link = page.locator('tbody tr').first().getByRole('link').first();
  // tileloom's elements ignore the page's element rules; a deal's text link takes them.
  await hostElementCss(
    page,
    [
      ['page heading', page.getByRole('heading', { level: 1 })],
      ['sort button', page.getByRole('columnheader').first().getByRole('button')],
      ['New deal link', page.getByRole('link', { name: 'New deal' })],
      ['navigation link', page.getByRole('link', { name: 'Pipeline' })],
    ],
    page.getByRole('button', { name: 'Next', exact: true }),
    async () => {
      const color = await link.evaluate((node) => getComputedStyle(node).color);
      check(color === 'rgb(100, 108, 255)', `a deal's link is ${color}, not the page's color`);
      // Before and after above are both wrong if the nav links take the browser's link style.
      for (const [name, weight] of [
        ['Pipeline', '400'],
        ['Deals', '500'],
      ]) {
        const nav = page.getByRole('link', { name, exact: true });
        const found = await nav.evaluate((node) => {
          const style = getComputedStyle(node);
          return {
            color: style.color,
            parent: getComputedStyle(node.closest('nav').parentElement).color,
            line: style.textDecorationLine,
            weight: style.fontWeight,
          };
        });
        const text = JSON.stringify(found);
        check(found.color === found.parent, `the ${name} nav link's color: ${text}`);
        check(!/^rgb\((100, 108, 255|0, 0, 238)\)$/.test(found.color), `${name} is blue: ${text}`);
        check(found.line === 'none', `the ${name} nav link is underlined: ${text}`);
        check(found.weight === weight, `the ${name} nav link's weight: ${text}`);
      }
    },
  );
  step("the page's element CSS doesn't reach the deals page; links keep the page's color");
  step("nav links take the page's text color, not the page's link style");

  await page.getByRole('combobox', { name: 'Stage' }).selectOption('Won');
  await page.waitForURL(/stage=Won/);
  await page.waitForFunction(() => !document.body.innerText.includes('of 1,000,000'));
  step(`filtered by stage: ${await total(page)}`);

  await page.getByRole('combobox', { name: 'Stage' }).selectOption('');
  await page.getByLabel('Search').fill('999999');
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1);
  step('searched a million names for one deal');
  await page.getByLabel('Search').fill('');
  await page.getByRole('combobox', { name: 'Stage' }).selectOption('Lead');
  await page.waitForURL(/stage=Lead/);
  await page.locator('[aria-busy="false"]').waitFor();

  await page.locator('tbody tr').first().getByRole('link').first().click();
  await page.getByRole('button', { name: 'Mark as won' }).click();
  await page.getByText(/^Marked .* as won$/).waitFor();
  check(!(await page.getByRole('button', { name: 'Mark as won' }).count()), 'action still offered');
  step('marked a deal as won; its activity is listed');

  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Amount').fill('123456');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('$123,456').waitFor();
  await page.reload();
  await page.getByText('$123,456').waitFor();
  step('edited a deal; the edit survives a reload');

  await page.getByRole('link', { name: 'Pipeline' }).click();
  await page.getByText('Open pipeline').waitFor();
  await page.waitForFunction(() => !document.body.innerText.includes('Waiting for'));
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).waitFor();
  step('pipeline dashboard shows every owner and saves');

  const title = page.getByRole('heading', { level: 2 });
  const edit = page.getByRole('button', { name: 'Edit', exact: true });
  await hostElementCss(
    page,
    [
      ['dashboard title', title],
      ['Edit button', edit],
    ],
    edit,
    async () => {
      const offset = (await middle(title)) - (await middle(edit));
      check(Math.abs(offset) <= 1, `the title's centre is ${offset}px off the Edit button's`);
    },
  );
  step("the page's element CSS doesn't reach the pipeline dashboard");

  // A second tab saves a change first; this tab's save is refused and keeps its edits.
  const other = await page.context().newPage();
  await other.goto(page.url());
  await other.getByRole('button', { name: 'Edit', exact: true }).click();
  // A real change: the revision is a hash of the saved text, so saving the same text isn't one.
  await other.getByRole('button', { name: 'Remove Won per month' }).click();
  await other.getByRole('button', { name: 'Save', exact: true }).click();
  await other.getByRole('button', { name: 'Edit', exact: true }).waitFor();
  await other.close();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('changed somewhere else').waitFor();
  check(await page.getByRole('button', { name: 'Save', exact: true }).count(), 'the edits closed');
  await page.reload();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).waitFor();
  step('a stale save says the dashboard changed elsewhere; after a reload it saves');

  await page.getByRole('link', { name: 'Contacts' }).click();
  await page.getByRole('combobox', { name: 'Owner' }).selectOption('u3');
  await page.waitForURL(/owner=u3/);
  await page.getByRole('link', { name: 'Pipeline' }).click();
  await page.waitForURL(/\/\?owner=u3$/);
  step('the owner picked on Contacts carries to the pipeline in the URL');
});

await run('viewer', async (page, step) => {
  await page.goto(`${base}/deals/d1`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  check(!(await page.getByRole('link', { name: 'Edit' }).count()), 'a viewer sees Edit');
  check(
    !(await page.getByRole('button', { name: 'Mark as won' }).count()),
    'a viewer sees the action',
  );
  await page.goto(`${base}/deals`);
  await page.locator('tbody tr').first().waitFor();
  check(!(await page.getByRole('link', { name: 'New deal' }).count()), 'a viewer sees New deal');
  step('a viewer reads deals and gets no buttons to change them');
});

rmSync(folder, { recursive: true, force: true });
console.log('The CRM passed.');
