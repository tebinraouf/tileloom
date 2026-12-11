import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Served from GitHub Pages under /tileloom/ in CI; '/' locally.
  base: process.env.PLAYGROUND_BASE ?? '/',
  plugins: [react(), tailwindcss()],
  // The docs run files from examples/*/shared. Those folders have no node_modules here, so their
  // imports of these packages resolve from this app instead.
  resolve: { dedupe: ['zod', '@tileloom/core'] },
});
