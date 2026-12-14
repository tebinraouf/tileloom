export interface DocMeta {
  /** The last part of the URL: /docs/<slug>. */
  slug: string;
  title: string;
  /** One line for the sidebar filter and the page's meta description. */
  summary: string;
  section: string;
  /** Extra words the sidebar filter should find this page by. */
  keywords: string;
}

/**
 * Every docs page, in reading order. The sidebar and the previous/next links come from this, and
 * so does the HTML file the build writes for each page (`vite.config.ts`). It imports nothing,
 * so the build can read it without React.
 */
export const DOC_META = [
  {
    slug: 'try-it',
    title: 'Try it now',
    summary: 'A live dashboard you can edit on the page: add, move and save widgets.',
    section: 'Get started',
    keywords: 'demo json edit wizard undo vite install run example',
  },
  {
    slug: 'is-it-for-you',
    title: 'Is tileloom for you?',
    summary:
      'What tileloom fits, when a grid library, embedded BI or an internal-tool builder fits better.',
    section: 'Get started',
    keywords:
      'compare comparison alternative alternatives vs versus react-grid-layout grid library embedded bi metabase superset retool appsmith internal tool builder when to use limits bundle size license mit stability',
  },
  {
    slug: 'frameworks',
    title: 'Frameworks',
    summary: 'Which frameworks have an example app that CI builds and tests, and how to run one.',
    section: 'Frameworks',
    keywords:
      'vite next nextjs next.js app router tanstack start react router remix ssr server components use client supported versions node degit example compatibility works with',
  },
  {
    slug: 'vite',
    title: 'Vite',
    summary: 'Run the Vite example, then add a dashboard to a new Vite app: fetch data, save it.',
    section: 'Frameworks',
    keywords:
      'spa single page app create vite react-ts proxy server.proxy cors public json fetch localStorage loadDashboard degit example stylesheet css chunk size strict mode',
  },
  {
    slug: 'nextjs',
    title: 'Next.js',
    summary:
      'Run the Next.js example, then add a dashboard to a new App Router app: route handler, server action.',
    section: 'Frameworks',
    keywords:
      'next nextjs next.js app router server components use client server action route handler create-next-app cache components suspense connection dehydrate hydrate dashboardQueries prefetch ssr degit example',
  },
  {
    slug: 'variables',
    title: 'Filters and variables',
    summary: 'Declare a variable, get a filter bar, and have every bound tile reload on a change.',
    section: 'Core concepts',
    keywords:
      'filter bar $var bindVariable select date range dateRange text number search region period initialVariables onVariablesChange url reload reset wizard edit filters dialog add remove default dropdown',
  },
  {
    slug: 'actions',
    title: 'Forms and actions',
    summary: 'Define an action, get a form tile, and have the tiles that show the data reload.',
    section: 'Guides',
    keywords:
      'form tile formWidget defineAction ActionError runAction inputSchema invalidates confirm write mutate mutation create submit post button validation inputs $ctx $var wizard refetch inputComponents InputProps own custom input components design system date picker stepper format',
  },
] as const satisfies readonly DocMeta[];

export type DocSlug = (typeof DOC_META)[number]['slug'];
