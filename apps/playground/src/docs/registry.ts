import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { DOC_META, type DocMeta, type DocSlug } from './meta';

export interface DocEntry extends DocMeta {
  /** Each page is its own chunk, loaded when it's first opened. */
  component: LazyExoticComponent<ComponentType>;
}

/** The component for each page in `meta.ts`. A new page needs an entry in both. */
const PAGES: Record<DocSlug, LazyExoticComponent<ComponentType>> = {
  'try-it': lazy(() => import('./pages/TryItPage')),
  'is-it-for-you': lazy(() => import('./pages/IsItForYouPage')),
  frameworks: lazy(() => import('./pages/FrameworksPage')),
  vite: lazy(() => import('./pages/VitePage')),
  nextjs: lazy(() => import('./pages/NextPage')),
  variables: lazy(() => import('./pages/VariablesPage')),
  actions: lazy(() => import('./pages/ActionsPage')),
};

/** Every docs page, in reading order. The sidebar and the previous/next links come from this. */
export const DOCS: readonly DocEntry[] = DOC_META.map((meta) => ({
  ...meta,
  component: PAGES[meta.slug],
}));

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
  { id: 'nextjs', name: 'Next.js', folder: 'next', guide: 'nextjs' },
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
