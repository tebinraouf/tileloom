// Builds every app under examples/ against the packages built from this commit and drives it in
// a browser (decisions 90 and 91). Run `pnpm build` first.
//
//   node scripts/examples/test.mjs           every example
//   node scripts/examples/test.mjs vite      only the named ones
//   node scripts/examples/test.mjs --keep    leave the temporary folder for a look afterwards
//   node scripts/examples/test.mjs stories   only the right-to-left stories (stories.mjs)
//
// After the examples it builds Storybook and measures the widgets' Right to left stories in the
// same browser (stories.mjs), so CI's examples job runs that check too.
//
// The folder in examples/ is never changed: each example is copied to a temporary folder, and
// only the copy's package.json is pointed at the packed tarballs.
import { execFile, spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { listExamples, workspaceVersions } from './check.mjs';
import { smoke } from './smoke.mjs';
import { rightToLeftStories } from './stories.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const args = process.argv.slice(2);
const keep = args.includes('--keep');
const named = args.filter((arg) => !arg.startsWith('--'));
// Not an example: the Storybook check that runs after them.
const STORIES = 'stories';
// Matched by name at any depth, so an example can't have a source folder with one of these names.
const NOT_COPIED = [
  'node_modules',
  'dist',
  'build',
  '.next',
  '.react-router',
  'data',
  'package-lock.json',
  '.env',
];

// The examples that fetch widget data on the server. Named here and not read from the page: a
// broken prefetch must fail, not pass as an example that doesn't prefetch (decision 152).
export const PREFETCHING = new Set(['next', 'tanstack-start']);
// The example and @tileloom/react must share one copy of each: the example makes the QueryClient
// that the dashboard uses.
const ONE_COPY = ['@tanstack/react-query', '@tanstack/query-core'];

/**
 * What to say about the first second copy of TanStack Query among a lockfile's `packages` keys,
 * or undefined when each package is installed once, at the top level, or not at all.
 */
export function secondCopy(keys) {
  for (const key of keys) {
    const name = ONE_COPY.find((entry) => key.endsWith(`node_modules/${entry}`));
    if (name && key !== `node_modules/${name}`) {
      return (
        `A second copy of ${name} was installed at ${key}. Pin the example's version inside ` +
        'the range @tileloom/react depends on.'
      );
    }
  }
}

/** Runs a command and resolves to its output. A failure carries the output in its message. */
async function run(command, commandArgs, cwd) {
  try {
    const { stdout } = await promisify(execFile)(command, commandArgs, {
      cwd,
      maxBuffer: 64 * 1024 * 1024,
    });
    return stdout;
  } catch (error) {
    throw new Error(
      `\`${command} ${commandArgs.join(' ')}\` failed in ${cwd}\n${error.stdout ?? ''}${error.stderr ?? ''}`,
      { cause: error },
    );
  }
}

/** Packs the published packages and resolves to each tarball's path, by package name. */
async function pack(tmp) {
  const tarballs = path.join(tmp, 'tarballs');
  await mkdir(tarballs);
  const result = {};
  for (const [name, version] of Object.entries(workspaceVersions())) {
    const folder = path.join(root, 'packages', name.replace('@tileloom/', ''));
    if (!existsSync(path.join(folder, 'dist'))) {
      throw new Error('Build the packages first: pnpm build');
    }
    // pnpm writes real versions where package.json says `workspace:`.
    await run('pnpm', ['pack', '--pack-destination', tarballs], folder);
    // @tileloom/core 0.8.2 is packed as tileloom-core-0.8.2.tgz.
    const file = path.join(tarballs, `${name.slice(1).replace('/', '-')}-${version}.tgz`);
    if (!existsSync(file)) throw new Error(`pnpm pack didn't write ${file}`);
    result[name] = { version, file };
  }
  return result;
}

/** Copies an example and points the copy at the tarballs, for every @tileloom package. */
async function prepare(name, tmp, tarballs) {
  const copy = path.join(tmp, name);
  await cp(path.join(root, 'examples', name), copy, {
    recursive: true,
    filter: (source) => !NOT_COPIED.includes(path.basename(source)),
  });
  const file = path.join(copy, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  // `overrides` sends the @tileloom/core that @tileloom/react depends on to the tarball too.
  pkg.overrides = { ...pkg.overrides };
  for (const [dependency, tarball] of Object.entries(tarballs)) {
    const spec = `file:${tarball.file}`;
    if (pkg.dependencies?.[dependency]) pkg.dependencies[dependency] = spec;
    pkg.overrides[dependency] = spec;
  }
  await writeFile(file, `${JSON.stringify(pkg, null, 2)}\n`);
  return copy;
}

/**
 * Fails unless the copy has exactly one copy of each @tileloom package, at this commit's version,
 * and no second copy of TanStack Query. An example that prefetches must also depend on
 * @tanstack/react-query itself, not import the one @tileloom/react happens to bring.
 */
async function checkInstalled(copy, tarballs, prefetches) {
  const lock = JSON.parse(await readFile(path.join(copy, 'package-lock.json'), 'utf8'));
  const second = secondCopy(Object.keys(lock.packages));
  if (second) throw new Error(second);
  const { dependencies } = JSON.parse(await readFile(path.join(copy, 'package.json'), 'utf8'));
  if (prefetches && !dependencies?.['@tanstack/react-query']) {
    throw new Error(
      'This example fetches widget data on the server, so its package.json needs ' +
        '@tanstack/react-query in "dependencies" (see examples/README.md).',
    );
  }
  const installed = Object.keys(lock.packages).filter((key) =>
    key.includes('node_modules/@tileloom/'),
  );
  for (const key of installed) {
    const name = key.slice(key.lastIndexOf('@tileloom/'));
    if (key !== `node_modules/${name}`) {
      throw new Error(`A second copy of ${name} was installed at ${key}.`);
    }
  }
  for (const [name, { version }] of Object.entries(tarballs)) {
    const file = path.join(copy, 'node_modules', name, 'package.json');
    const found = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')).version : 'nothing';
    if (found !== version) {
      throw new Error(`${name} should be ${version} from this commit, but ${found} was installed.`);
    }
  }
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

/** Starts the built example with `npm start` and resolves once it answers. */
async function start(copy, dashboardFile, env) {
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  // Its own process group, so stopping it also stops the server npm started.
  const child = spawn('npm', ['start'], {
    cwd: copy,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DASHBOARD_FILE: dashboardFile,
      ...env,
    },
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  let running = true;
  const exited = new Promise((resolve) =>
    child.on('exit', () => {
      running = false;
      resolve();
    }),
  );
  const signal = (name) => {
    try {
      process.kill(-child.pid, name);
    } catch {
      // Already gone.
    }
  };
  const stop = async () => {
    signal('SIGTERM');
    const timer = setTimeout(() => signal('SIGKILL'), 5000);
    await exited;
    clearTimeout(timer);
  };
  const lastLines = () => output.trimEnd().split('\n').slice(-40).join('\n');

  for (let waited = 0; waited < 30_000 && running; waited += 200) {
    try {
      // The page itself: every example serves one, whatever endpoints it has.
      if ((await fetch(`${url}/`)).ok) return { url, stop, output: lastLines };
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  await stop();
  throw new Error(`\`npm start\` didn't answer on ${url}/.\n${lastLines()}`);
}

async function testExample(name, tmp, tarballs) {
  const log = (step) => console.log(`${name} › ${step}`);
  let step = 'copy';
  try {
    const copy = await prepare(name, tmp, tarballs);
    log((step = 'install'));
    await run('npm', ['install', '--no-fund', '--no-audit'], copy);
    await checkInstalled(copy, tarballs, PREFETCHING.has(name));
    log((step = 'audit'));
    await run('npm', ['audit'], copy);
    log((step = 'build'));
    await run('npm', ['run', 'build'], copy);
    step = 'smoke';
    const dashboardFile = path.join(tmp, `${name}-data`, 'dashboard.json');
    await smoke({
      start: (env) => start(copy, dashboardFile, env),
      log: (pass) => log(`smoke: ${pass}`),
      dashboardFile,
      prefetches: PREFETCHING.has(name),
      screenshot: path.join(tmp, `${name}-failure.png`),
    });
    return true;
  } catch (error) {
    console.error(`\n${name} › ${step} failed\n${error.stack ?? error}\n`);
    return false;
  }
}

/** Builds Storybook from the sources and measures its Right to left stories in Chromium. */
async function testStories(tmp) {
  const log = (step) => console.log(`${STORIES} › ${step}`);
  let browser;
  try {
    log('build');
    const dir = path.join(tmp, 'storybook');
    await run('pnpm', ['build-storybook', '--quiet', '--output-dir', dir], root);
    browser = await chromium.launch(
      process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
    );
    await rightToLeftStories({ browser, dir, log });
    return true;
  } catch (error) {
    console.error(`\n${STORIES} failed\n${error.stack ?? error}\n`);
    return false;
  } finally {
    await browser?.close();
  }
}

async function main() {
  const all = listExamples();
  const unknown = named.filter((name) => name !== STORIES && !all.includes(name));
  if (unknown.length > 0) {
    throw new Error(`No such example: ${unknown.join(', ')}. There are: ${all.join(', ')}`);
  }
  const missing = [...PREFETCHING].filter((name) => !all.includes(name));
  if (missing.length > 0) {
    throw new Error(`PREFETCHING names ${missing.join(', ')}, which isn't under examples/.`);
  }
  const examples = named.length > 0 ? named.filter((name) => name !== STORIES) : all;
  const stories = named.length === 0 || named.includes(STORIES);
  const tmp = await mkdtemp(path.join(tmpdir(), 'tileloom-examples-'));
  const failed = [];
  try {
    if (examples.length > 0) {
      console.log('packages › pack');
      const tarballs = await pack(tmp);
      for (const name of examples) {
        if (!(await testExample(name, tmp, tarballs))) failed.push(name);
      }
    }
    if (stories && !(await testStories(tmp))) failed.push(STORIES);
  } finally {
    // After a failure the folder stays, because it holds the screenshot.
    if (keep || failed.length > 0) console.log(`Left for a look: ${tmp}`);
    else await rm(tmp, { recursive: true, force: true });
  }
  if (failed.length > 0) {
    console.error(
      `examples: ${failed.length} failed (${failed.join(', ')}), ${examples.length + Number(stories) - failed.length} passed`,
    );
    process.exit(1);
  }
  console.log(`examples: ${examples.length + Number(stories)} passed`);
}

// Not when a test imports this file for `secondCopy` and `PREFETCHING`. Node gives this file's
// real path in `import.meta.url`, so a symlink in the path it was started with is followed too.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
