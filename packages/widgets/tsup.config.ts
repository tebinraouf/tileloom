import { defineConfig } from 'tsup';

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/kpi.tsx',
    'src/table.tsx',
    'src/list.tsx',
    'src/line.tsx',
    'src/bar.tsx',
  ],
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  target: 'es2022',
});
