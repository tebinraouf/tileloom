import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { DOC_META } from './src/docs/meta';
import { docHtml } from './src/docs/static-html';

/**
 * Writes dist/docs/<slug>/index.html for every docs page, dist/docs/index.html for the first
 * one and dist/playground/index.html, so GitHub Pages answers a deep link with 200 (and a docs
 * page with its own title) instead of the 404 fallback.
 */
function docsPages(): Plugin {
  return {
    name: 'tileloom-docs-pages',
    apply: 'build',
    async writeBundle({ dir }) {
      if (!dir) return;
      const index = await readFile(join(dir, 'index.html'), 'utf8');
      const pages = [
        ...DOC_META.map((page) => ({ path: join('docs', page.slug), page })),
        { path: 'docs', page: DOC_META[0] },
      ];
      for (const { path, page } of pages) {
        await mkdir(join(dir, path), { recursive: true });
        await writeFile(join(dir, path, 'index.html'), docHtml(index, page));
      }
      // The playground is a route of the same app, with the site's own head.
      await mkdir(join(dir, 'playground'), { recursive: true });
      await writeFile(join(dir, 'playground', 'index.html'), index);
    },
  };
}

export default defineConfig({
  // Served from GitHub Pages under /tileloom/ in CI; '/' locally.
  base: process.env.PLAYGROUND_BASE ?? '/',
  plugins: [react(), tailwindcss(), docsPages()],
  // The docs run files from examples/*/shared. Those folders have no node_modules here, so their
  // imports of these packages resolve from this app instead.
  resolve: { dedupe: ['zod', '@tileloom/core'] },
});
