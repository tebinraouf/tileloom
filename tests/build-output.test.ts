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
import { basename, dirname, join, relative } from 'node:path';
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

/**
 * Every .js and .cjs file in a package's dist, chunks and subfolders included. Before a build, the
 * entries from the exports map stand in, so each one fails with the "not built" message.
 */
function builtFiles(pkg: string): string[] {
  const dist = fileURLToPath(new URL(`packages/${pkg}/dist/`, root));
  return existsSync(dist)
    ? readdirSync(dist, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.c?js$/.test(entry.name))
        .map((entry) => relative(fileURLToPath(root), join(entry.parentPath, entry.name)))
    : entryFiles(pkg);
}

/** A package in a temp directory for the build scripts to run in. The caller removes it. */
function fixture(pkg: object, files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'tileloom-build-script-'));
  mkdirSync(join(dir, 'dist'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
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
  const files = builtFiles('core');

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

// tsup with treeshake on ends each file with two identical comments, Rollup's and its own.
// scripts/dedupe-source-map-comment.mjs removes the extra one after tsup (decision 153).
describe.each(['core', 'react', 'widgets'])(
  '@tileloom/%s ends each built file with one sourceMappingURL comment',
  (pkg) => {
    const files = builtFiles(pkg);

    it('finds the built files', () => {
      expect(files.length).toBeGreaterThanOrEqual(entryFiles(pkg).length);
    });

    it.each(files)('%s', (file) => {
      const source = read(file);
      const name = basename(file);
      const count = source.match(/^\/\/# sourceMappingURL=/gm)?.length ?? 0;
      expect(
        count,
        `${file} has ${count} sourceMappingURL comments; it must have exactly one. ` +
          (count === 0
            ? 'Check "sourcemap: true" in the package\'s tsup.config.ts.'
            : "tsup with treeshake writes two (Rollup's and its own), and " +
              'scripts/dedupe-source-map-comment.mjs removes the extra after tsup. Check that ' +
              'this package\'s "build" script runs it (decision 153).'),
      ).toBe(1);

      const lastLine = source.trimEnd().split(/\r?\n/).at(-1);
      expect(
        lastLine,
        `${file} must end with //# sourceMappingURL=${name}.map, and ends with "${lastLine}". ` +
          'Nothing may be written after the comment; a build step that adds code must put it above.',
      ).toBe(`//# sourceMappingURL=${name}.map`);

      expect(
        existsSync(new URL(`${file}.map`, root)),
        `${file} points at ${name}.map, which isn't in dist. ` +
          'Check "sourcemap: true" in tsup.config.ts.',
      ).toBe(true);
    });
  },
);

describe('scripts/dedupe-source-map-comment.mjs', () => {
  const script = (name: string) => fileURLToPath(new URL(`scripts/${name}.mjs`, root));
  const run = (cwd: string, name = 'dedupe-source-map-comment') =>
    execFileSync(process.execPath, [script(name)], { cwd, stdio: 'pipe' });
  const pkg = { name: 'fixture', exports: { '.': { import: { default: './dist/index.js' } } } };
  const twice = (name: string) =>
    `//# sourceMappingURL=${name}.map\n//# sourceMappingURL=${name}.map`;

  it('keeps the last of the identical comments in every JavaScript file, and changes nothing else', () => {
    const untouched = {
      'dist/one.cjs': "'use strict';\n//# sourceMappingURL=one.cjs.map",
      'dist/index.js.map': JSON.stringify({ version: 3, sources: ['a.ts'], mappings: 'AAAA' }),
      'dist/index.d.ts': `export {};\n${twice('index.d.ts')}`,
      'dist/styles.css': `.a{}\n${twice('styles.css')}`,
    };
    const dir = fixture(pkg, {
      'dist/index.js': `export * from './chunk-A.js';\n${twice('index.js')}`,
      'dist/chunk-A.js': `export const a = 1;\n${twice('chunk-A.js')}\n`,
      'dist/index.mjs': `export {};\n${twice('index.mjs')}`,
      'dist/lazy/chunk-B.js': `export const b = 2;\r\n${twice('chunk-B.js').replace('\n', '\r\n')}\r\n`,
      // A directory with a file's name is skipped, not read.
      'dist/folder.js/notes.txt': twice('notes.txt'),
      ...untouched,
    });
    try {
      expect(run(dir).toString()).toContain(
        'removed a duplicate sourceMappingURL comment from 4 files',
      );
      expect(run(dir).toString()).toContain('found no duplicates');
      expect(readFileSync(join(dir, 'dist/index.js'), 'utf8')).toBe(
        "export * from './chunk-A.js';\n//# sourceMappingURL=index.js.map",
      );
      expect(readFileSync(join(dir, 'dist/chunk-A.js'), 'utf8')).toBe(
        'export const a = 1;\n//# sourceMappingURL=chunk-A.js.map\n',
      );
      expect(readFileSync(join(dir, 'dist/index.mjs'), 'utf8')).toBe(
        'export {};\n//# sourceMappingURL=index.mjs.map',
      );
      expect(readFileSync(join(dir, 'dist/lazy/chunk-B.js'), 'utf8')).toBe(
        'export const b = 2;\r\n//# sourceMappingURL=chunk-B.js.map\r\n',
      );
      for (const [name, content] of Object.entries(untouched)) {
        expect(readFileSync(join(dir, name), 'utf8'), name).toBe(content);
      }

      run(dir, 'add-use-client');
      expect(readFileSync(join(dir, 'dist/index.js'), 'utf8')).toBe(
        "'use client';\nexport * from './chunk-A.js';\n//# sourceMappingURL=index.js.map",
      );
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('removes only the comments that end the file, not a line like them inside a string', () => {
    const string = 'export const text = `\n//# sourceMappingURL=index.js.map\n`;\n';
    const files = {
      'dist/index.js': `${string}${twice('index.js')}`,
      'dist/one.js': `${string}//# sourceMappingURL=one.js.map\n`,
      'dist/other.js': `export const text = \`\n//# sourceMappingURL=a.map\n\`;\n${twice('other.js')}`,
    };
    const dir = fixture(pkg, files);
    try {
      expect(run(dir).toString()).toContain(
        'removed a duplicate sourceMappingURL comment from 2 files',
      );
      expect(readFileSync(join(dir, 'dist/index.js'), 'utf8')).toBe(
        `${string}//# sourceMappingURL=index.js.map`,
      );
      expect(readFileSync(join(dir, 'dist/one.js'), 'utf8')).toBe(files['dist/one.js']);
      expect(readFileSync(join(dir, 'dist/other.js'), 'utf8')).toBe(
        'export const text = `\n//# sourceMappingURL=a.map\n`;\n//# sourceMappingURL=other.js.map',
      );
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('fails when the comments name different files, and writes nothing', () => {
    const files = {
      'dist/a.js': `export const a = 1;\n${twice('a.js')}`,
      'dist/index.js': 'export {};\n//# sourceMappingURL=a.map\n//# sourceMappingURL=b.map',
    };
    const dir = fixture(pkg, files);
    try {
      expect(() => run(dir)).toThrow(
        'fixture: dist/index.js has sourceMappingURL comments that name different files (a.map, b.map)',
      );
      for (const [name, content] of Object.entries(files)) {
        expect(readFileSync(join(dir, name), 'utf8'), name).toBe(content);
      }
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it.each([
    { name: 'dist is empty', keepDist: true },
    { name: 'there is no dist', keepDist: false },
  ])('fails when $name', ({ keepDist }) => {
    const dir = fixture(pkg, {});
    if (!keepDist) rmSync(join(dir, 'dist'), { recursive: true });
    try {
      expect(() => run(dir)).toThrow(
        'fixture: no built files in dist. Run tsup before this script.',
      );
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

// The host's input components are drawn by a file of their own, which dashboards without
// `inputComponents` never ask for (decision 158). Only the ES module build is split into files.
describe('@tileloom/react keeps the host-input code in its own chunk', () => {
  const dist = 'packages/react/dist';
  const files = builtFiles('react')
    .map((file) => basename(file))
    .filter((file) => file.endsWith('.js'));
  const named = (prefix: string) => files.filter((file) => file.startsWith(prefix));

  it('builds one HostField chunk', () => {
    expect(named('HostField-')).toHaveLength(1);
  });

  it.each(['FormTile-', 'AddWidgetDialog-', 'HostFilter-'])(
    'is a dynamic import in %s',
    (prefix) => {
      const [chunk] = named('HostField-');
      const [caller] = named(prefix);
      const source = read(`${dist}/${caller}`);
      expect(source).toContain(`import('./${chunk}')`);
      // Nothing else in the file may name it: a static import would load it with the caller.
      expect(source.split(chunk!)).toHaveLength(2);
    },
  );

  it('is named by no other file, the one with FieldInput included', () => {
    const [chunk] = named('HostField-');
    const callers = files
      .filter((file) => read(`${dist}/${file}`).includes(chunk!))
      .map((file) => file.replace(/-.*/, ''));
    expect(callers.sort()).toEqual(['AddWidgetDialog', 'FormTile', 'HostField', 'HostFilter']);
    const fieldInput = files.filter((file) =>
      read(`${dist}/${file}`).includes('function FieldInput('),
    );
    expect(fieldInput).toHaveLength(1);
    expect(read(`${dist}/${fieldInput[0]}`)).not.toContain('HostField');
  });

  // `chunk-*` files hold code that more than one built file needs. A view-only dashboard
  // downloads only the ones `index.js` imports statically: the initial load. The chunk with
  // `FieldInput` is downloaded only by the wizard, the form tile and Edit filters, and the
  // shared lazy chunks entry counts it (decision 168). Code that only the wizard or only the
  // form tile calls lives in their own files (decision 158), so it costs neither budget.
  it('keeps code with one caller out of the shared chunk-* files', () => {
    const shared = named('chunk-')
      .map((file) => read(`${dist}/${file}`))
      .join('\n');
    expect(shared).toContain('function FieldInput(');
    expect(shared).not.toMatch(/function (rawValue|invalidateDataSources)\(/);
    expect(read(`${dist}/${named('AddWidgetDialog-')[0]}`)).toContain('function rawValue(');
    expect(read(`${dist}/${named('FormTile-')[0]}`)).toContain('function invalidateDataSources(');
  });

  // If it shared a module with the other files, the bundler would move that module into a new
  // `chunk-*` file. If `index.js` imports that file statically, it is in the initial load.
  // Otherwise the shared lazy chunks entry counts it (decision 168).
  it('imports no other tileloom file', () => {
    const [chunk] = named('HostField-');
    const source = read(`${dist}/${chunk}`);
    const imports = [...source.matchAll(/^import .* from ['"]([^'"]+)['"];$/gm)].map(
      (match) => match[1],
    );
    expect(imports.sort()).toEqual(['react', 'react/jsx-runtime']);
    expect(source).not.toMatch(/import\(|require\(/);
  });

  // The filter bar's adapter for the host's inputs (decision 191). The same rule applies: a
  // module it shared with index.js would move into a `chunk-*` file in the initial load.
  it('builds one HostFilter chunk, imported only by index.js, behind import()', () => {
    const [chunk] = named('HostFilter-');
    expect(named('HostFilter-')).toHaveLength(1);
    const callers = files.filter((file) => read(`${dist}/${file}`).includes(chunk!));
    expect(callers.sort()).toEqual([chunk, 'index.js']);
    const index = read(`${dist}/index.js`);
    expect(index).toContain(`import('./${chunk}')`);
    expect(index.split(chunk!)).toHaveLength(2);
  });

  it('keeps the HostFilter chunk free of other tileloom files, except HostField behind import()', () => {
    const [chunk] = named('HostFilter-');
    const source = read(`${dist}/${chunk}`);
    const imports = [...source.matchAll(/^import .* from ['"]([^'"]+)['"];$/gm)].map(
      (match) => match[1],
    );
    expect(imports.sort()).toEqual(['react', 'react/jsx-runtime']);
    const loaded = [...source.matchAll(/import\(['"]\.\/([^'"]+)['"]\)/g)].map((match) => match[1]);
    expect(loaded).toEqual(named('HostField-'));
    expect(source).not.toMatch(/require\(/);
  });
});

// The size budgets for the react ES module build take their file lists from the built files
// (decision 168). A variable, so TypeScript doesn't look for types the files don't have.
const loadFilesScript = '../scripts/react-load-files.mjs';
const { loadFiles, reactLoadFiles } = (await import(loadFilesScript)) as {
  reactLoadFiles: (distDir: string) => { initial: string[]; sharedLazy: string[] };
  loadFiles: (
    distDir: string,
    options: { entry: string; shown: string; what: string },
  ) => { initial: string[]; lazy: string[] };
};

describe('scripts/react-load-files.mjs', () => {
  const load = (files: Record<string, string>, folder = 'dist') => {
    const dir = fixture(
      {},
      Object.fromEntries(Object.entries(files).map(([name, text]) => [`dist/${name}`, text])),
    );
    try {
      return reactLoadFiles(join(dir, folder));
    } finally {
      rmSync(dir, { recursive: true });
    }
  };

  it('starts from another entry, and lists the files it names only through import()', () => {
    const dir = fixture(
      {},
      {
        'dist/line.js': "import { a } from './chunk-A.js';\nimport('./echarts-line-X.js');",
        'dist/chunk-A.js': "import('./echarts-line-X.js');",
        'dist/echarts-line-X.js': "import { b } from './chunk-B.js';",
        'dist/chunk-B.js': '',
        'dist/index.js': '',
      },
    );
    try {
      const options = { entry: 'line.js', shown: 'packages/widgets/dist', what: 'line.js loads' };
      expect(loadFiles(join(dir, 'dist'), options)).toEqual({
        initial: ['chunk-A.js', 'line.js'],
        lazy: ['echarts-line-X.js'],
        names: expect.any(Array),
      });
      expect(() => loadFiles(join(dir, 'dist'), { ...options, entry: 'bar.js' })).toThrow(
        'packages/widgets/dist/bar.js doesn\'t exist. Run "pnpm build" first',
      );
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('follows a chain of static imports', () => {
    expect(
      load({
        'index.js': "import { a } from './chunk-A.js';\n//# sourceMappingURL=index.js.map",
        'chunk-A.js': 'import { b } from "./chunk-B.js";\n//# sourceMappingURL=chunk-A.js.map',
        'chunk-B.js': 'export const b = 1;',
        // Not JavaScript of the ES module build, so never listed.
        'index.cjs': "require('./chunk-A.js');",
        'chunk-A.js.map': '{}',
      }),
    ).toEqual({ initial: ['chunk-A.js', 'chunk-B.js', 'index.js'], sharedLazy: [] });
  });

  it("doesn't count a source map's name as a reference to the file", () => {
    expect(
      load({
        'index.js': "import { a } from './chunk-A.js';\n// built with chunk-A.js.map",
        'chunk-A.js': 'export const a = 1;',
      }).initial,
    ).toEqual(['chunk-A.js', 'index.js']);
  });

  it('reads the forms a minifier writes', () => {
    expect(
      load({
        'index.js': 'import{a}from"./chunk-A.js";export*from"./chunk-B.js";import("./Lazy-X.js")',
        'chunk-A.js': '',
        'chunk-B.js': '',
        'Lazy-X.js': '',
      }).initial,
    ).toEqual(['chunk-A.js', 'chunk-B.js', 'index.js']);
  });

  it('leaves out a file behind import() and what that file imports statically', () => {
    expect(
      load({
        'index.js': "const Lazy = lazy(() => import('./Lazy-X.js'));",
        'Lazy-X.js': "import { a } from './chunk-A.js';\nimport('./Other-Y.js');",
        'Other-Y.js': "import { a } from './chunk-A.js';",
        'chunk-A.js': 'export const a = 1;',
      }),
    ).toEqual({ initial: ['index.js'], sharedLazy: ['chunk-A.js'] });
  });

  it('puts a file in the initial load when it is imported both ways', () => {
    expect(
      load({
        'index.js': "import './chunk-A.js';\nimport('./chunk-A.js');",
        'chunk-A.js': 'export const a = 1;',
      }).initial,
    ).toEqual(['chunk-A.js', 'index.js']);
  });

  it('ends on a cycle', () => {
    expect(
      load({
        'index.js': "import { a } from './chunk-A.js';",
        'chunk-A.js': "import { b } from './chunk-B.js';\nimport './index.js';",
        'chunk-B.js': "import { a } from './chunk-A.js';",
      }).initial,
    ).toEqual(['chunk-A.js', 'chunk-B.js', 'index.js']);
  });

  it("counts export from and a bare import './x.js' as static", () => {
    expect(
      load({
        'index.js': "export { a } from './chunk-A.js';\nexport * from './chunk-B.js';",
        'chunk-A.js': "import './chunk-C.js';",
        'chunk-B.js': '',
        'chunk-C.js': '',
        'chunk-D.js': '',
      }),
    ).toEqual({
      initial: ['chunk-A.js', 'chunk-B.js', 'chunk-C.js', 'index.js'],
      sharedLazy: ['chunk-D.js'],
    });
  });

  it.each([
    "const next = './chunk-A.js';",
    "import { a } from './chunk-A.js';\nconst again = 'chunk-A.js';",
    "import(/* webpackIgnore: true */ './chunk-A.js');",
    "require('./chunk-A.js');",
    // Names that only end in a keyword.
    "myimport('./chunk-A.js');",
    "loader.import('./chunk-A.js');",
    "$import('./chunk-A.js');",
    "const xfrom = 1;\nxfrom './chunk-A.js';",
  ])("stops when a file name is in a form it doesn't know: %s", (text) => {
    expect(() => load({ 'index.js': text, 'chunk-A.js': '' })).toThrow(
      "Can't tell what a view-only dashboard downloads: packages/react/dist/index.js mentions " +
        'chunk-A.js in a way that is neither a static import nor import(). Look at that line of ' +
        'the built file, then teach scripts/react-load-files.mjs the new form (decision 168).',
    );
  });

  it("stops when an imported file isn't in dist", () => {
    expect(() => load({ 'index.js': "import { a } from './chunk-A.js';" })).toThrow(
      "Can't tell what a view-only dashboard downloads: packages/react/dist/index.js imports " +
        './chunk-A.js, which isn\'t in dist. Run "pnpm build" again.',
    );
  });

  it.each(['styles.css', 'sub/chunk-A.js'])(
    "doesn't say to build again when the import is ./%s",
    (name) => {
      expect(() =>
        load({ 'index.js': `import './${name}';`, [name]: '', 'chunk-A.js': '' }),
      ).toThrow(
        "Can't tell what a view-only dashboard downloads: packages/react/dist/index.js imports " +
          `./${name}, which is not a .js file directly in dist, and the script follows nothing ` +
          'else. Look at that line of the built file, then teach scripts/react-load-files.mjs ' +
          'this kind of file (decision 168).',
      );
    },
  );

  it.each([
    { name: 'dist is missing', files: {}, folder: 'missing' },
    { name: 'index.js is missing', files: { 'chunk-A.js': '' } },
    // Only regular files in dist are read, so a folder with the name doesn't count.
    { name: 'index.js is a folder', files: { 'index.js/notes.txt': '' } },
  ] as { name: string; files: Record<string, string>; folder?: string }[])(
    'says to build first when $name',
    ({ files, folder }) => {
      expect(() => load(files, folder)).toThrow(
        'packages/react/dist/index.js doesn\'t exist. Run "pnpm build" first; the size check ' +
          'reads the built files.',
      );
    },
  );
});

describe('the size budgets of the @tileloom/react ES module build', () => {
  const dist = 'packages/react/dist';
  const files = builtFiles('react')
    .filter((file) => dirname(file) === dist && file.endsWith('.js'))
    .map((file) => basename(file));

  it('counts in the initial load only what a view-only dashboard downloads', () => {
    read(`${dist}/index.js`);
    const { initial, sharedLazy } = reactLoadFiles(fileURLToPath(new URL(dist, root)));
    expect(initial).toContain('index.js');
    expect(
      initial.filter((file) =>
        [
          'AddWidgetDialog-',
          'FormTile-',
          'HostField-',
          'HostFilter-',
          'EditFiltersDialog-',
          'EditGrid-',
        ].some((prefix) => file.startsWith(prefix)),
      ),
    ).toEqual([]);
    // toContain, so a second shared lazy chunk doesn't fail this.
    const [fieldInput] = files.filter((file) =>
      read(`${dist}/${file}`).includes('function FieldInput('),
    );
    expect(sharedLazy).toContain(fieldInput);
  });

  it('counts every file in at least one entry of .size-limit.mjs', async () => {
    read(`${dist}/index.js`);
    const config = '../.size-limit.mjs';
    const { default: entries } = (await import(config)) as {
      default: { path: string | string[]; rolldown?: boolean }[];
    };
    // The entries that measure files as built. Their paths are file names or have one `*`.
    const patterns = entries
      .filter((entry) => entry.rolldown === false)
      .flatMap((entry) => entry.path)
      .map((path) => path.split('*'));
    const uncounted = files.filter(
      (file) =>
        !patterns.some(([start, end]) =>
          end === undefined
            ? `${dist}/${file}` === start
            : `${dist}/${file}`.startsWith(start!) && file.endsWith(end),
        ),
    );
    expect(
      uncounted.map(
        (file) =>
          `${dist}/${file} is counted by no entry in .size-limit.mjs. Every file of the ES ` +
          'module build needs a budget: give the new lazy file its own entry (decision 168).',
      ),
    ).toEqual([]);
  });
});

/** The bare module names a built file imports statically, `require` included. */
function packagesImported(source: string): string[] {
  return [
    ...source.matchAll(/(?<![\w$.])(?:from|import|require\()\s*['"]([^'"./][^'"]*)['"]/g),
  ].map((match) => match[1]!);
}

// A dashboard without charts never downloads ECharts, and one with charts downloads it when the
// first chart draws (decision 196). A host's bundler follows the ES module build's static
// imports into its main file, so none of them may reach ECharts or ZRender.
describe('@tileloom/widgets keeps ECharts behind import()', () => {
  const dist = 'packages/widgets/dist';
  const graph = (entry: string) => {
    read(`${dist}/${entry}`);
    return loadFiles(fileURLToPath(new URL(dist, root)), {
      entry,
      shown: dist,
      what: `${entry} loads at first`,
    });
  };

  it.each(['index.js', 'kpi.js', 'table.js', 'list.js', 'line.js', 'bar.js'])(
    'imports no ECharts from %s or any file it imports statically',
    (entry) => {
      const { initial } = graph(entry);
      const reached = initial.flatMap((file) => packagesImported(read(`${dist}/${file}`)));
      expect(reached.filter((name) => /^(echarts|zrender)(\/|$)/.test(name))).toEqual([]);
    },
  );

  it.each([
    ['line.js', 'echarts-line-', 'LineChart'],
    ['bar.js', 'echarts-bar-', 'BarChart'],
  ])('reaches one ECharts file from %s, only through import()', (entry, prefix, chart) => {
    const { lazy } = graph(entry);
    expect(lazy).toHaveLength(1);
    expect(lazy[0]).toMatch(new RegExp(`^${prefix}[\\w-]+\\.js$`));
    const source = read(`${dist}/${lazy[0]}`);
    expect(packagesImported(source).sort()).toEqual([
      'echarts/charts',
      'echarts/components',
      'echarts/core',
      'echarts/renderers',
    ]);
    // The parts are registered inside init, where a bundler can't drop the call: with
    // "sideEffects": false a top-level registration was dropped and the chart drew nothing.
    expect(source).toMatch(new RegExp(`var init = \\(node\\) => \\{\\s+use\\(\\[${chart},`));
    expect(read(`${dist}/${entry}`).split(lazy[0]!)).toHaveLength(2);
  });
});

// View mode never downloads react-grid-layout's drag-and-resize grid (decision 197).
describe('@tileloom/react loads the drag-and-resize grid on the first Edit', () => {
  const dist = 'packages/react/dist';
  const files = builtFiles('react')
    .filter((file) => dirname(file) === dist && file.endsWith('.js'))
    .map((file) => basename(file));

  it('imports only the measuring and packing helpers of react-grid-layout at first', () => {
    read(`${dist}/index.js`);
    const { initial } = reactLoadFiles(fileURLToPath(new URL(dist, root)));
    const named = initial.flatMap((file) =>
      [
        ...read(`${dist}/${file}`).matchAll(
          /import\s*\{([^}]*)\}\s*from\s*['"]react-grid-layout(?:\/[^'"]*)?['"]/g,
        ),
      ].flatMap((match) => match[1]!.split(',').map((name) => name.trim())),
    );
    expect(named.sort()).toEqual([
      'getBreakpointFromWidth',
      'useContainerWidth',
      'verticalCompactor',
    ]);
    const all = initial.flatMap((file) => packagesImported(read(`${dist}/${file}`)));
    expect(new Set(all.filter((name) => name.startsWith('react-grid-layout')))).toEqual(
      new Set(['react-grid-layout']),
    );
  });

  it('builds one EditGrid chunk, named only by index.js, behind import()', () => {
    const chunks = files.filter((file) => file.startsWith('EditGrid-'));
    expect(chunks).toHaveLength(1);
    const [chunk] = chunks;
    const callers = files.filter(
      (file) => file !== chunk && read(`${dist}/${file}`).includes(chunk!),
    );
    expect(callers).toEqual(['index.js']);
    const index = read(`${dist}/index.js`);
    expect(index).toContain(`import('./${chunk}')`);
    expect(index.split(chunk!)).toHaveLength(2);
  });

  it('keeps the EditGrid chunk free of other tileloom files', () => {
    const [chunk] = files.filter((file) => file.startsWith('EditGrid-'));
    const source = read(`${dist}/${chunk}`);
    expect(packagesImported(source).sort()).toEqual([
      'react',
      'react-grid-layout',
      'react/jsx-runtime',
    ]);
    expect(source).not.toMatch(/from\s*['"]\.|import\(/);
  });
});
