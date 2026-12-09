import { fileURLToPath } from 'node:url';
import { defineMain } from '@storybook/react-vite/node';
import tailwindcss from '@tailwindcss/vite';

const fromRoot = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

export default defineMain({
  framework: '@storybook/react-vite',
  stories: ['../docs/storybook/**/*.mdx', '../packages/*/src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  core: { disableTelemetry: true },
  async viteFinal(config) {
    const { mergeConfig } = await import('vite');
    return mergeConfig(config, {
      plugins: [tailwindcss()],
      resolve: {
        // Stories run against package sources, so no build is needed first.
        alias: [
          // Entry points such as `@tileloom/core/forms` map to `src/forms.ts`.
          {
            find: /^@tileloom\/(core|react|widgets)\/([\w-]+)$/,
            replacement: fromRoot('packages/$1/src/$2.ts'),
          },
          { find: /^@tileloom\/core$/, replacement: fromRoot('packages/core/src/index.ts') },
          { find: /^@tileloom\/react$/, replacement: fromRoot('packages/react/src/index.ts') },
          { find: /^@tileloom\/widgets$/, replacement: fromRoot('packages/widgets/src/index.ts') },
          { find: /^@\//, replacement: fromRoot('packages/react/src/') },
        ],
      },
    });
  },
});
