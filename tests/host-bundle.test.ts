// Builds two small apps with Vite's JavaScript API against the built packages, as a host app
// would bundle them, and checks what ends up in the file a browser downloads first (decisions 196
// and 197). `pnpm verify` and CI run `pnpm build` before the tests.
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

// Vite's own warning limit, in bytes of minified JavaScript.
const WARNING_LIMIT = 500 * 1024;

/** The JavaScript chunks Vite writes for `fixture`, without writing them. */
async function bundle(fixture: string): Promise<Rolldown.OutputChunk[]> {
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
  return outputs
    .flatMap((output) => output.output)
    .filter((file): file is Rolldown.OutputChunk => file.type === 'chunk');
}

/** Whether a chunk holds a module from one of these packages. */
const has = (chunk: Rolldown.OutputChunk, packages: RegExp) =>
  chunk.moduleIds.some((id) => packages.test(id.replaceAll('\\', '/')));

const ECHARTS = /\/node_modules\/(echarts|zrender)\//;
const DRAG_AND_RESIZE = /\/node_modules\/(react-draggable|react-resizable)\//;

describe('the first file of a host app built with Vite', () => {
  it('has no ECharts and no drag-and-resize code for one KPI tile, and stays under the warning', async () => {
    const chunks = await bundle('kpi.js');
    const [entry, ...others] = chunks.filter((chunk) => chunk.isEntry);
    expect(others).toEqual([]);
    expect(has(entry!, ECHARTS)).toBe(false);
    expect(has(entry!, DRAG_AND_RESIZE)).toBe(false);
    expect(chunks.some((chunk) => has(chunk, ECHARTS))).toBe(false);
    // The grid comes in a file of its own, requested on the first Edit.
    const grid = chunks.filter((chunk) => has(chunk, DRAG_AND_RESIZE));
    expect(grid).toHaveLength(1);
    expect(grid[0]!.isDynamicEntry).toBe(true);
    for (const chunk of chunks) expect(chunk.code.length).toBeLessThan(WARNING_LIMIT);
  }, 120_000);

  it('downloads ECharts only behind import() for a KPI tile and a line chart', async () => {
    const chunks = await bundle('kpi-line.js');
    const entry = chunks.find((chunk) => chunk.isEntry)!;
    expect(has(entry, ECHARTS)).toBe(false);
    expect(entry.code.length).toBeLessThan(WARNING_LIMIT);
    const statics = new Set(entry.imports);
    const withECharts = chunks.filter((chunk) => has(chunk, ECHARTS));
    expect(withECharts).toHaveLength(1);
    expect(withECharts[0]!.isDynamicEntry).toBe(true);
    expect(statics.has(withECharts[0]!.fileName)).toBe(false);
    expect(entry.dynamicImports).toContain(withECharts[0]!.fileName);
  }, 120_000);
});
