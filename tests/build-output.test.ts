// Reads the built packages from disk. `pnpm verify` and CI run `pnpm build` before the tests.
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

type ExportsMap = Record<
  string,
  string | { import?: { default?: string }; require?: { default?: string } }
>;

const root = new URL('../', import.meta.url);

function read(path: string): string {
  const url = new URL(path, root);
  if (!existsSync(url)) {
    throw new Error(
      `${path} doesn't exist. Run "pnpm build" first; this test reads the built files.`,
    );
  }
  return readFileSync(url, 'utf8');
}

/** The JavaScript files a package's "exports" map points at, as paths from the repo root. */
function entryFiles(pkg: string): string[] {
  const { exports } = JSON.parse(read(`packages/${pkg}/package.json`)) as { exports: ExportsMap };
  return Object.values(exports)
    .flatMap((entry) =>
      typeof entry === 'string' ? [] : [entry.import?.default, entry.require?.default],
    )
    .filter((path): path is string => path !== undefined && /\.c?js$/.test(path))
    .map((path) => `packages/${pkg}/${path.replace(/^\.\//, '')}`);
}

describe.each([
  { pkg: 'react', count: 2 },
  { pkg: 'widgets', count: 12 },
])("@tileloom/$pkg starts its entry files with 'use client'", ({ pkg, count }) => {
  const files = entryFiles(pkg);

  it(`finds ${count} entry files in the exports map`, () => {
    expect(files).toHaveLength(count);
  });

  it.each(files)('%s', (file) => {
    expect(
      /^'use client';\r?\n/.test(read(file)),
      `${file} must start with 'use client'; so a server component can import it (decision 88). ` +
        'The line is added after tsup runs, because tsup drops a banner when treeshake is on. ' +
        'Check the build step that adds it, and that this entry is listed in the package\'s "exports".',
    ).toBe(true);
  });
});

describe("@tileloom/core is built without 'use client'", () => {
  // Every .js and .cjs file in dist, chunks included. Before a build, the entries from the
  // exports map stand in, so each one fails with the "not built" message.
  const dist = new URL('packages/core/dist/', root);
  const files = existsSync(dist)
    ? readdirSync(dist)
        .filter((name) => /\.c?js$/.test(name))
        .map((name) => `packages/core/dist/${name}`)
    : entryFiles('core');

  it('finds the built files', () => {
    expect(files.length).toBeGreaterThanOrEqual(entryFiles('core').length);
  });

  it.each(files)('%s', (file) => {
    expect(
      read(file).includes('use client'),
      `${file} contains 'use client'. Core's build must stay without it so data sources, ` +
        'validation and actions can run on the server (decision 88).',
    ).toBe(false);
  });
});

// A server component calls `dashboardQueries`, which it can't do through a client module.
describe('@tileloom/core/queries is for server code', () => {
  const files = entryFiles('core').filter((file) => /\/queries\.c?js$/.test(file));

  it('is in the exports map, as an ES module and as CommonJS', () => {
    expect(files).toEqual(['packages/core/dist/queries.js', 'packages/core/dist/queries.cjs']);
  });

  it.each(files)("%s has no 'use client' and no import of React or TanStack Query", (file) => {
    const source = read(file);
    expect(source).not.toContain('use client');
    expect(source).not.toMatch(/(from|require\()\s*['"](react|@tanstack\/)/);
  });

  it('exports dashboardQueries and nothing else', async () => {
    const queries = (await import(
      fileURLToPath(new URL('packages/core/dist/queries.js', root))
    )) as Record<string, unknown>;
    expect(Object.keys(queries)).toEqual(['dashboardQueries']);
  });

  it('is not re-exported by @tileloom/react, where it would become a client reference', async () => {
    const react = (await import(
      fileURLToPath(new URL('packages/react/dist/index.js', root))
    )) as Record<string, unknown>;
    expect(react).not.toHaveProperty('dashboardQueries');
    for (const file of entryFiles('react')) expect(read(file)).not.toContain('dashboardQueries');
  });
});

describe('source maps of the entry files', () => {
  it.each(['packages/widgets/dist/kpi.js.map', 'packages/widgets/dist/kpi.cjs.map'])(
    '%s accounts for the added line',
    (file) => {
      const map = JSON.parse(read(file)) as { mappings: string };
      expect(map.mappings.startsWith(';')).toBe(true);
    },
  );
});

describe('scripts/add-use-client.mjs', () => {
  const script = fileURLToPath(new URL('scripts/add-use-client.mjs', root));
  const run = (cwd: string) => execFileSync(process.execPath, [script], { cwd, stdio: 'pipe' });

  function fixture(pkg: object, files: Record<string, string>): string {
    const dir = mkdtempSync(join(tmpdir(), 'tileloom-use-client-'));
    mkdirSync(join(dir, 'dist'));
    writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
    return dir;
  }

  const pkg = {
    name: 'fixture',
    exports: {
      '.': {
        import: { types: './dist/index.d.ts', default: './dist/index.js' },
        require: { types: './dist/index.d.cts', default: './dist/index.cjs' },
      },
      './package.json': './package.json',
      './styles.css': './dist/styles.css',
    },
  };

  it('adds the line to each entry once, moves the source map down a line and leaves chunks alone', () => {
    const dir = fixture(pkg, {
      'dist/index.js': "export * from './chunk-A.js';\n//# sourceMappingURL=index.js.map",
      'dist/index.js.map': JSON.stringify({ version: 3, sources: ['a.ts'], mappings: 'AAAA;AACA' }),
      'dist/index.cjs': "'use strict';\n",
      'dist/chunk-A.js': 'export const a = 1;\n',
    });
    try {
      run(dir);
      run(dir);
      expect(readFileSync(join(dir, 'dist/index.js'), 'utf8')).toBe(
        "'use client';\nexport * from './chunk-A.js';\n//# sourceMappingURL=index.js.map",
      );
      expect(JSON.parse(readFileSync(join(dir, 'dist/index.js.map'), 'utf8'))).toEqual({
        version: 3,
        sources: ['a.ts'],
        mappings: ';AAAA;AACA',
      });
      expect(readFileSync(join(dir, 'dist/index.cjs'), 'utf8')).toBe(
        "'use client';\n'use strict';\n",
      );
      expect(readFileSync(join(dir, 'dist/chunk-A.js'), 'utf8')).toBe('export const a = 1;\n');
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it.each([
    { name: 'an entry is not built', pkg, message: "dist/index.js doesn't exist" },
    { name: 'the exports map has no entry', pkg: { name: 'fixture' }, message: 'no .js or .cjs' },
  ])('fails when $name', ({ pkg, message }) => {
    const dir = fixture(pkg, {});
    try {
      expect(() => run(dir)).toThrow(message);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});

// webpack in Next.js rejects `export *` in a client module ("unsupported to use "export *" in a
// client boundary"), so the react entry names everything it re-exports from core (decision 99).
describe('@tileloom/react re-exports core by name', () => {
  it.each(entryFiles('react'))('%s has no export *', (file) => {
    const source = read(file);
    expect(source, `${file} must not use export * (decision 99)`).not.toMatch(/export \*/);
    // In the CJS build tsup turns `export *` into a loop that copies each key onto `exports`.
    expect(source, `${file} must not re-export a whole module (decision 99)`).not.toMatch(
      /Object\.defineProperty\(exports, k,/,
    );
  });

  it.each(['index', 'actions'])('offers every value @tileloom/core/%s exports', async (entry) => {
    const core = (await import(
      fileURLToPath(new URL(`packages/core/dist/${entry}.js`, root))
    )) as Record<string, unknown>;
    const react = (await import(
      fileURLToPath(new URL('packages/react/dist/index.js', root))
    )) as Record<string, unknown>;
    const missing = Object.keys(core).filter((name) => react[name] !== core[name]);
    expect(missing, 'add these to the core re-exports in packages/react/src/index.ts').toEqual([]);
  });

  // One TypeScript program reads the three declaration files; it takes a few seconds on CI.
  it(
    'offers every type @tileloom/core and @tileloom/core/actions export',
    { timeout: 30_000 },
    () => {
      const files = ['react/dist/index.d.ts', 'core/dist/index.d.ts', 'core/dist/actions.d.ts'].map(
        (path) => fileURLToPath(new URL(`packages/${path}`, root)),
      );
      const program = ts.createProgram(files, { strict: true, skipLibCheck: true });
      const checker = program.getTypeChecker();
      const [react, ...core] = files.map(
        (file) =>
          new Set(
            checker
              .getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(file)!)!)
              .map((symbol) => symbol.name),
          ),
      );
      // Core's `Dashboard` type is offered as `DashboardJson`; `Dashboard` is the component.
      const missing = core
        .flatMap((names) => [...names])
        .filter((name) => !react!.has(name === 'Dashboard' ? 'DashboardJson' : name));
      expect(missing, 'add these to the core re-exports in packages/react/src/index.ts').toEqual(
        [],
      );
    },
  );
});
