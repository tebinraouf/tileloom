import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    catalog: 'src/catalog/index.ts',
    storage: 'src/storage/index.ts',
    react: 'src/react/index.ts',
    'tanstack-router': 'src/tanstack-router/index.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  target: 'es2022',
});
