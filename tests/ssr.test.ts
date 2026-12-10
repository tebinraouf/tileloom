// Server rendering and hydration of the built package, on both React majors the peer range
// allows. `pnpm verify` and CI run `pnpm build` before the tests.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const smoke = fileURLToPath(new URL('./ssr-smoke.mjs', import.meta.url));
const react18 = new URL('./react-18/register.mjs', import.meta.url).href;

interface Report {
  react: string;
  streaming: boolean;
  canary: boolean;
  problems: string[];
}

/** Runs the smoke script in its own Node process, with React's development build. */
function run(args: string[], flags: string[]): Report {
  const result = spawnSync(process.execPath, [...args, smoke, ...flags], {
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'development', NODE_OPTIONS: '' },
    timeout: 60_000,
  });
  const line = result.stdout.trim().split('\n').at(-1) ?? '';
  if (!line.startsWith('{')) {
    throw new Error(
      `tests/ssr-smoke.mjs stopped before its report (exit ${String(result.status)}). ` +
        'Run "pnpm build" first; it imports packages/react/dist.\n' +
        result.stderr,
    );
  }
  return JSON.parse(line) as Report;
}

describe.each([
  { major: '19', args: [] },
  { major: '18', args: ['--import', react18] },
])('the built <Dashboard> on React $major', ({ major, args }) => {
  it.each([
    { name: 'renders to a string and hydrates', flags: [] },
    { name: 'renders to a stream', flags: ['--stream'] },
  ])('$name without an error, a warning or a mismatch', ({ flags }) => {
    const report = run(args, flags);
    expect(report.react.split('.')[0]).toBe(major);
    expect(report.streaming).toBe(flags.length > 0);
    // The script noticed the mistakes it makes on purpose, so an empty list means something.
    expect(report.canary).toBe(true);
    expect(report.problems).toEqual([]);
  });
});
