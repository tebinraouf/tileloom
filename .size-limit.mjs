import { fileURLToPath } from 'node:url';
import { reactLoadFiles } from './scripts/react-load-files.mjs';

const { initial, sharedLazy } = reactLoadFiles(
  fileURLToPath(new URL('packages/react/dist', import.meta.url)),
);
const inDist = (name) => `packages/react/dist/${name}`;

export default [
  {
    name: '@tileloom/core',
    path: 'packages/core/dist/index.js',
    import: '*',
    ignore: ['zod'],
    limit: '6 kB',
  },
  {
    name: '@tileloom/core (with zod/mini)',
    path: 'packages/core/dist/index.js',
    import: '*',
    limit: '12 kB',
  },
  {
    name: '@tileloom/core/forms',
    path: 'packages/core/dist/forms.js',
    import: '*',
    ignore: ['zod'],
    limit: '2 kB',
  },
  {
    name: '@tileloom/core/actions',
    path: 'packages/core/dist/actions.js',
    import: '*',
    ignore: ['zod'],
    limit: '1.5 kB',
  },
  {
    name: '@tileloom/core/queries',
    path: 'packages/core/dist/queries.js',
    import: '*',
    ignore: ['zod'],
    limit: '4.6 kB',
  },
  {
    name: '@tileloom/react (own code, deps excluded, wizard included)',
    path: 'packages/react/dist/index.js',
    import: '*',
    ignore: [
      'react',
      'react-dom',
      'zod',
      '@tileloom/core',
      'react-grid-layout',
      '@tanstack/react-query',
      '@tanstack/react-form',
      '@tanstack/react-store',
      'class-variance-authority',
      'clsx',
      'lucide-react',
    ],
    limit: '30 kB',
  },
  // The initial load is what a view-only dashboard without a form tile downloads: index.js and the
  // files it imports statically. The shared lazy chunks are the other chunk-*.js files, which only
  // files behind import() ask for. Both lists come from scripts/react-load-files.mjs. The two
  // limits added up to the 14.5 kB of decision 99 until the shared lazy chunks went from 1.25 kB
  // to 1.3 kB for the built-in input's native types (decision 201), so they now add up to
  // 14.55 kB. The files are measured as built, and a chunk's name is part of the files that
  // import it, so the figures move by up to about 40 B when a name changes (decision 168).
  {
    name: '@tileloom/react initial load (a view-only dashboard without a form tile, unminified)',
    path: initial.map(inDist),
    limit: '13.25 kB',
    rolldown: false,
  },
  // Left out when there is no such chunk: size-limit stops on an entry without files.
  ...(sharedLazy.length === 0
    ? []
    : [
        {
          name: '@tileloom/react shared lazy chunks (loaded with the wizard, a form tile or Edit filters, unminified)',
          path: sharedLazy.map(inDist),
          limit: '1.3 kB',
          rolldown: false,
        },
      ]),
  {
    name: '@tileloom/react wizard chunk (loaded when editing, unminified)',
    path: ['packages/react/dist/AddWidgetDialog-*.js'],
    limit: '8 kB',
    rolldown: false,
  },
  {
    name: '@tileloom/react edit grid chunk (loaded the first time someone presses Edit, unminified)',
    path: 'packages/react/dist/EditGrid-*.js',
    limit: '1 kB',
    rolldown: false,
  },
  {
    name: '@tileloom/react form tile chunk (loaded when a dashboard has a form tile, unminified)',
    path: 'packages/react/dist/FormTile-*.js',
    limit: '4 kB',
    rolldown: false,
  },
  {
    name: '@tileloom/react host input chunk (loaded when inputComponents matches a field, unminified)',
    path: 'packages/react/dist/HostField-*.js',
    limit: '2 kB',
    rolldown: false,
  },
  {
    name: '@tileloom/react host filter chunk (loaded when a dashboard with filters has inputComponents, unminified)',
    path: 'packages/react/dist/HostFilter-*.js',
    limit: '2.25 kB',
    rolldown: false,
  },
  // Raised from 4.5 kB for the host's Type and Default dropdowns and default dates (decision 200).
  {
    name: '@tileloom/react edit filters chunk (loaded when Edit filters is opened, unminified)',
    path: 'packages/react/dist/EditFiltersDialog-*.js',
    limit: '4.75 kB',
    rolldown: false,
  },
  {
    name: '@tileloom/widgets/kpi (own code, deps excluded)',
    path: 'packages/widgets/dist/kpi.js',
    import: '*',
    ignore: ['react', 'react-dom', 'zod', 'lucide-react', '@tileloom/react', '@tileloom/core'],
    limit: '3 kB',
  },
  {
    name: '@tileloom/widgets/table (own code, deps excluded)',
    path: 'packages/widgets/dist/table.js',
    import: '*',
    ignore: [
      'react',
      'react-dom',
      'zod',
      'lucide-react',
      '@tileloom/react',
      '@tileloom/core',
      '@tanstack/react-table',
      '@tanstack/react-virtual',
    ],
    limit: '3 kB',
  },
  {
    name: '@tileloom/widgets/table with TanStack Table and Virtual',
    path: 'packages/widgets/dist/table.js',
    import: '*',
    ignore: ['react', 'react-dom', 'zod', 'lucide-react', '@tileloom/react', '@tileloom/core'],
    limit: '25 kB',
  },
  {
    name: '@tileloom/widgets/list (own code, deps excluded)',
    path: 'packages/widgets/dist/list.js',
    import: '*',
    ignore: [
      'react',
      'react-dom',
      'zod',
      'lucide-react',
      '@tileloom/react',
      '@tileloom/core',
      '@tanstack/react-virtual',
    ],
    limit: '3 kB',
  },
  {
    name: '@tileloom/widgets/list with TanStack Virtual',
    path: 'packages/widgets/dist/list.js',
    import: '*',
    ignore: ['react', 'react-dom', 'zod', 'lucide-react', '@tileloom/react', '@tileloom/core'],
    limit: '14 kB',
  },
  {
    name: '@tileloom/widgets/line (own code, deps excluded)',
    path: 'packages/widgets/dist/line.js',
    import: '*',
    ignore: [
      'react',
      'react-dom',
      'zod',
      'lucide-react',
      '@tileloom/react',
      '@tileloom/core',
      'echarts',
    ],
    limit: '4 kB',
  },
  {
    name: '@tileloom/widgets/line with the ECharts parts it uses',
    path: 'packages/widgets/dist/line.js',
    import: '*',
    ignore: ['react', 'react-dom', 'zod', 'lucide-react', '@tileloom/react', '@tileloom/core'],
    limit: '160 kB',
  },
  {
    name: '@tileloom/widgets/bar (own code, deps excluded)',
    path: 'packages/widgets/dist/bar.js',
    import: '*',
    ignore: [
      'react',
      'react-dom',
      'zod',
      'lucide-react',
      '@tileloom/react',
      '@tileloom/core',
      'echarts',
    ],
    limit: '4 kB',
  },
  {
    name: '@tileloom/widgets/bar with the ECharts parts it uses',
    path: 'packages/widgets/dist/bar.js',
    import: '*',
    ignore: ['react', 'react-dom', 'zod', 'lucide-react', '@tileloom/react', '@tileloom/core'],
    limit: '160 kB',
  },
  {
    name: '@tileloom/react styles.css',
    path: 'packages/react/dist/styles.css',
    limit: '12 kB',
    rolldown: false,
  },
  // The app layer (decision 177). Its React runtime loads the dashboard renderer only when a
  // dashboard page opens, so an app without one never downloads it.
  {
    name: '@tileloom/app (the spec, zod excluded)',
    path: 'packages/app/dist/index.js',
    import: '*',
    ignore: ['zod'],
    limit: '2.25 kB',
  },
  {
    name: '@tileloom/app/react (own code, deps excluded)',
    path: 'packages/app/dist/react.js',
    import: '*',
    ignore: [
      'react',
      'react-dom',
      'zod',
      '@tileloom/react',
      '@tileloom/core',
      '@tanstack/react-query',
      '@tanstack/react-store',
    ],
    limit: '8.5 kB',
  },
  {
    name: '@tileloom/app/catalog (the catalog as JSON and the prompt, zod excluded)',
    path: 'packages/app/dist/catalog.js',
    import: '*',
    ignore: ['zod'],
    limit: '2.25 kB',
  },
  {
    name: '@tileloom/app/storage (localStorage and HTTP adapters)',
    path: 'packages/app/dist/storage.js',
    import: '*',
    limit: '1.25 kB',
  },
  {
    name: '@tileloom/app/tanstack-router (own code, deps excluded)',
    path: 'packages/app/dist/tanstack-router.js',
    import: '*',
    ignore: ['react', '@tanstack/react-router'],
    limit: '0.5 kB',
  },
];
