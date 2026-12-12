// The examples' browser test refuses an install with two copies of TanStack Query, and names the
// examples that fetch widget data on the server (scripts/examples/test.mjs, `secondCopy` and
// `PREFETCHING`). The lockfile it reads is written by npm from whatever an example depends on,
// so the keys are made up here.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

// Variables, so TypeScript doesn't look for types the scripts don't have.
const testScript = '../scripts/examples/test.mjs';
const checkScript = '../scripts/examples/check.mjs';
const { secondCopy, PREFETCHING } = (await import(testScript)) as {
  secondCopy: (keys: string[]) => string | undefined;
  PREFETCHING: Set<string>;
};
const { listExamples } = (await import(checkScript)) as { listExamples: () => string[] };

const NAMES = ['@tanstack/react-query', '@tanstack/query-core'];
const TOP_LEVEL = NAMES.map((name) => `node_modules/${name}`);
// A lockfile key for some other package, or for one of the two at the top level.
const other = fc
  .oneof(fc.string(), fc.constantFrom('', 'node_modules/react', ...TOP_LEVEL))
  .filter((key) => TOP_LEVEL.includes(key) || !NAMES.some((name) => key.endsWith(name)));
// Where npm puts a copy it couldn't hoist: under the package that asked for it.
const nested = fc
  .tuple(fc.string({ minLength: 1 }), fc.constantFrom(...TOP_LEVEL))
  .map(([parent, key]) => `node_modules/${parent}/${key}`);

describe('secondCopy in scripts/examples/test.mjs', () => {
  it('passes a lockfile with one copy of each package, or none', () => {
    fc.assert(
      fc.property(fc.array(other), (keys) => {
        expect(secondCopy(keys)).toBeUndefined();
      }),
    );
    expect(secondCopy([])).toBeUndefined();
    expect(secondCopy(['', 'node_modules/@tileloom/react', ...TOP_LEVEL])).toBeUndefined();
  });

  it('names a nested copy wherever it is in the list', () => {
    fc.assert(
      fc.property(fc.array(other), nested, fc.array(other), (before, key, after) => {
        const message = secondCopy([...before, key, ...after]);
        expect(message).toContain(`was installed at ${key}.`);
        expect(message).toContain(key.endsWith('query-core') ? NAMES[1] : NAMES[0]);
      }),
    );
  });

  it('catches the copies npm really makes', () => {
    expect(secondCopy(['node_modules/@tileloom/react/node_modules/@tanstack/react-query'])).toBe(
      'A second copy of @tanstack/react-query was installed at ' +
        'node_modules/@tileloom/react/node_modules/@tanstack/react-query. ' +
        "Pin the example's version inside the range @tileloom/react depends on.",
    );
    expect(
      secondCopy([
        ...TOP_LEVEL,
        'node_modules/@tanstack/react-query/node_modules/@tanstack/query-core',
      ]),
    ).toContain('A second copy of @tanstack/query-core');
    // A package whose name only ends the same way isn't TanStack Query.
    expect(secondCopy(['node_modules/a/node_modules/not-@tanstack/query-core'])).toBeUndefined();
  });
});

/** Whether any source file of an example mentions `text`. */
function mentions(example: string, text: string): boolean {
  const folder = path.join(import.meta.dirname, '../examples', example);
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .filter((entry) => !entry.parentPath.includes('node_modules'))
    .some((entry) => readFileSync(path.join(entry.parentPath, entry.name), 'utf8').includes(text));
}

describe('PREFETCHING in scripts/examples/test.mjs', () => {
  it('names only examples that exist', () => {
    expect(listExamples()).toEqual(expect.arrayContaining([...PREFETCHING]));
    expect([...PREFETCHING].sort()).toEqual(['next', 'tanstack-start']);
  });

  // An example that prefetches but isn't named would be tested as one that doesn't, and one
  // that is named but stopped prefetching should say so here, before the browser test does.
  it.each(listExamples())('names %s exactly when it lists its queries on the server', (name) => {
    expect(mentions(name, '@tileloom/core/queries')).toBe(PREFETCHING.has(name));
  });

  it.each([...PREFETCHING])('finds an exact @tanstack/react-query in %s', (name) => {
    const file = path.join(import.meta.dirname, '../examples', name, 'package.json');
    const { dependencies } = JSON.parse(readFileSync(file, 'utf8')) as {
      dependencies: Record<string, string>;
    };
    expect(dependencies['@tanstack/react-query']).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
