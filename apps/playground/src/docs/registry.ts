import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface DocEntry {
  /** The last part of the URL: /docs/<slug>. */
  slug: string;
  title: string;
  /** One line for the sidebar filter and the page's meta description. */
  summary: string;
  section: string;
  /** Extra words the sidebar filter should find this page by. */
  keywords: string;
  /** Each page is its own chunk, loaded when it's first opened. */
  component: LazyExoticComponent<ComponentType>;
}

/** Every docs page, in reading order. The sidebar and the previous/next links come from this. */
export const DOCS: readonly DocEntry[] = [
  {
    slug: 'try-it',
    title: 'Try it now',
    summary: 'A live dashboard you can edit on the page: add, move and save widgets.',
    section: 'Get started',
    keywords: 'demo json edit wizard undo vite install run example',
    component: lazy(() => import('./pages/TryItPage')),
  },
  {
    slug: 'frameworks',
    title: 'Frameworks',
    summary: 'Which frameworks have an example app that CI builds and tests, and how to run one.',
    section: 'Frameworks',
    keywords:
      'vite next nextjs next.js app router tanstack start react router remix ssr server components use client supported versions node degit example compatibility works with',
    component: lazy(() => import('./pages/FrameworksPage')),
  },
  {
    slug: 'vite',
    title: 'Vite',
    summary: 'Run the Vite example, then add a dashboard to a new Vite app: fetch data, save it.',
    section: 'Frameworks',
    keywords:
      'spa single page app create vite react-ts proxy server.proxy cors public json fetch localStorage loadDashboard degit example stylesheet css chunk size strict mode',
    component: lazy(() => import('./pages/VitePage')),
  },
  {
    slug: 'variables',
    title: 'Filters and variables',
    summary: 'Declare a variable, get a filter bar, and have every bound tile reload on a change.',
    section: 'Core concepts',
    keywords:
      'filter bar $var bindVariable select date range dateRange text number search region period initialVariables onVariablesChange url reload reset wizard edit filters dialog add remove default dropdown',
    component: lazy(() => import('./pages/VariablesPage')),
  },
  {
    slug: 'actions',
    title: 'Forms and actions',
    summary: 'Define an action, get a form tile, and have the tiles that show the data reload.',
    section: 'Guides',
    keywords:
      'form tile formWidget defineAction ActionError runAction inputSchema invalidates confirm write mutate mutation create submit post button validation inputs $ctx $var wizard refetch inputComponents InputProps own custom input components design system date picker stepper format',
    component: lazy(() => import('./pages/ActionsPage')),
  },
];

export const FIRST_DOC = DOCS[0]!.slug;

export const REPO = 'https://github.com/tebinraouf/tileloom';

/**
 * The frameworks with an example app under examples/ that is green in CI, in the order the
 * site shows them. `id` is the heading on the Frameworks page that says how to run the example.
 * `guide` is the slug of the framework's own page once it has one; links go there instead.
 * Add one here only when its example passes the smoke test on main.
 */
export const FRAMEWORKS = [
  { id: 'vite', name: 'Vite', folder: 'vite', guide: 'vite' },
  { id: 'nextjs', name: 'Next.js', folder: 'next', guide: undefined },
  { id: 'tanstack-start', name: 'TanStack Start', folder: 'tanstack-start', guide: undefined },
  { id: 'react-router', name: 'React Router', folder: 'react-router', guide: undefined },
] as const;

/** Places outside the docs that the sidebar links to. */
export const RESOURCES: readonly { label: string; href: string; external: boolean }[] = [
  { label: 'Playground', href: `${import.meta.env.BASE_URL}playground`, external: false },
  { label: 'Storybook', href: `${import.meta.env.BASE_URL}storybook/`, external: false },
  { label: 'Changelog', href: `${REPO}/releases`, external: true },
  { label: 'Roadmap', href: `${REPO}/blob/main/ROADMAP.md`, external: true },
  { label: 'GitHub', href: REPO, external: true },
];
