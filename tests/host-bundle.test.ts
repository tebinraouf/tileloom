// Builds two small apps with Vite's JavaScript API against the built packages, as a host app
// would bundle them, and checks what ends up in the file a browser downloads first (decision
// 196) and what its stylesheet keeps of tileloom's grid rules (decision 197). `pnpm verify` and
// CI run `pnpm build` before the tests.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build, type Rolldown } from 'vite';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const dist = (path: string) => {
  const file = fileURLToPath(new URL(`packages/${path}`, root));
  if (!existsSync(file)) {
    throw new Error(
      `${file} doesn't exist. Run "pnpm build" first; this test reads the built files.`,
    );
  }
  return file;
};

/** The JavaScript chunks Vite makes for `fixture`, without writing them, and its CSS. */
async function bundle(fixture: string): Promise<Rolldown.OutputChunk[] & { css: string }> {
  // Vitest sets NODE_ENV to `test`, and Vite then bundles React's development build.
  const nodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    root: fileURLToPath(new URL('tests/host-bundle/', root)),
    resolve: {
      alias: [
        { find: /^@tileloom\/react$/, replacement: dist('react/dist/index.js') },
        { find: /^@tileloom\/react\/styles\.css$/, replacement: dist('react/dist/styles.css') },
        { find: /^@tileloom\/widgets\/kpi$/, replacement: dist('widgets/dist/kpi.js') },
        { find: /^@tileloom\/widgets\/line$/, replacement: dist('widgets/dist/line.js') },
      ],
    },
    build: {
      write: false,
      rolldownOptions: { input: fileURLToPath(new URL(`tests/host-bundle/${fixture}`, root)) },
    },
  }).finally(() => {
    process.env.NODE_ENV = nodeEnv;
  });
  const outputs = (Array.isArray(result) ? result : [result]) as Rolldown.RolldownOutput[];
  const files = outputs.flatMap((output) => output.output);
  const css = files
    .filter((file) => file.type === 'asset' && file.fileName.endsWith('.css'))
    .map((file) => String((file as Rolldown.OutputAsset).source))
    .join('');
  return Object.assign(
    files.filter((file): file is Rolldown.OutputChunk => file.type === 'chunk'),
    { css },
  );
}

const withDragAndResize = (chunk: Rolldown.OutputChunk) =>
  chunk.moduleIds.some((id) =>
    /\/node_modules\/(react-draggable|react-resizable)\//.test(id.replaceAll('\\', '/')),
  );

const withECharts = (chunk: Rolldown.OutputChunk) =>
  chunk.moduleIds.some((id) =>
    /\/node_modules\/(echarts|zrender)\//.test(id.replaceAll('\\', '/')),
  );

const withTailwindMerge = (chunk: Rolldown.OutputChunk) =>
  chunk.moduleIds.some((id) => /\/node_modules\/tailwind-merge\//.test(id.replaceAll('\\', '/')));

/** The entry and every chunk it imports statically, which a browser downloads before it runs. */
function firstLoad(chunks: Rolldown.OutputChunk[]): Rolldown.OutputChunk[] {
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const found = chunks.filter((chunk) => chunk.isEntry);
  for (const chunk of found) {
    for (const name of chunk.imports) {
      const imported = byName.get(name);
      if (imported && !found.includes(imported)) found.push(imported);
    }
  }
  return found;
}

describe('the first file of a host app built with Vite', () => {
  it('has no ECharts anywhere for one KPI tile', async () => {
    const chunks = await bundle('kpi.js');
    expect(chunks.filter((chunk) => chunk.isEntry)).toHaveLength(1);
    expect(chunks.filter(withECharts)).toEqual([]);
  }, 120_000);

  // tileloom's `cn` joins classes without tailwind-merge (decision 199).
  it.each(['kpi.js', 'kpi-line.js'])(
    'has no tailwind-merge anywhere for %s',
    async (fixture) => {
      const chunks = await bundle(fixture);
      expect(chunks.filter(withTailwindMerge)).toEqual([]);
    },
    120_000,
  );

  // View mode draws the tiles with tileloom's CSS grid, so react-grid-layout's drag and resize
  // code waits for the first Edit (decision 197). Vite warns about a file over 500 kB.
  it('leaves the drag-and-resize grid out of the first load, and stays under 500 kB', async () => {
    const chunks = await bundle('kpi.js');
    const first = firstLoad(chunks);
    expect(first.filter(withDragAndResize)).toEqual([]);
    const grid = chunks.filter(withDragAndResize);
    expect(grid).toHaveLength(1);
    expect(grid[0]!.isDynamicEntry).toBe(true);
    for (const chunk of first) expect(chunk.code.length).toBeLessThan(500_000);
    // With tailwind-merge it was 468,666 characters (decision 199).
    expect(chunks.find((chunk) => chunk.isEntry)!.code.length).toBeLessThan(450_000);
    // Lightning CSS, which Vite 8 minifies CSS with, rewrites :dir() into a list of :lang()
    // selectors that misses a page whose direction comes from `dir` alone. The grid's rules use
    // neither, so nothing in them depends on how the page sets its direction.
    expect(chunks.css).toContain('.tl-grid');
    expect(chunks.css).not.toMatch(/:lang\(|:dir\(/);
  }, 120_000);

  it('downloads ECharts only behind import() for a KPI tile and a line chart', async () => {
    const chunks = await bundle('kpi-line.js');
    const entries = chunks.filter((chunk) => chunk.isEntry);
    expect(entries).toHaveLength(1);
    const [entry] = entries;
    expect(withECharts(entry!)).toBe(false);
    // Before decision 196 ECharts was in it, for 1,062,913 characters.
    expect(entry!.code.length).toBeLessThan(1_063_000);
    const first = firstLoad(chunks);
    const charts = chunks.filter(withECharts);
    expect(charts.length).toBeGreaterThan(0);
    for (const chunk of charts) {
      expect(chunk.isDynamicEntry).toBe(true);
      expect(first).not.toContain(chunk);
    }
  }, 120_000);
});
