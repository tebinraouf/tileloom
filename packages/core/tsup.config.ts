import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/forms.ts', 'src/actions.ts', 'src/queries.ts'],
  // Each entry carries its own copy of what it shares (the registry), so adding an entry
  // never moves code out of `index.js` into a chunk (decision 65).
  splitting: false,
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  target: 'es2022',
});
