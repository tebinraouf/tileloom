import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { BookOpen, Braces, ExternalLink, Feather, Link2, Palette, ShieldCheck } from 'lucide-react';
import { CodeBlock } from './CodeBlock';
import { HeroLoom } from './HeroLoom';
import { LayoutDemo } from './LayoutDemo';
import { LiveDemo } from './LiveDemo';
import { FIRST_DOC, FRAMEWORKS } from '../docs/registry';

const REPO = 'https://github.com/tebinraouf/tileloom';
const STORYBOOK = `${import.meta.env.BASE_URL}storybook/`;

const STEPS: {
  title: string;
  status: 'today' | 'planned';
  label: string;
  code: string;
  note: ReactNode;
}[] = [
  {
    title: 'Install',
    status: 'today',
    label: 'terminal',
    code: `npm install @tileloom/react @tileloom/widgets zod`,
    note: (
      <>
        Then add <code>import '@tileloom/react/styles.css'</code> once, anywhere in your app.
      </>
    ),
  },
  {
    title: 'Describe your data',
    status: 'today',
    label: 'data-sources.ts',
    code: `import { defineDataSource } from '@tileloom/react';
import * as z from 'zod';

export const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: z.object({
    storeId: z.string(),
    days: z.number().default(30),
  }),
  // You fetch. tileloom passes validated params and an abort signal.
  async query({ storeId, days }, { signal }) {
    const query = new URLSearchParams({ storeId, days: String(days) });
    const res = await fetch(\`/api/revenue?\${query}\`, { signal });
    return res.json(); // { value: 48210, previous: 41870, unit: 'USD' }
  },
});`,
    note: (
      <>
        The params form in the add-widget wizard is generated from <code>paramsSchema</code>. Return
        the wrong shape and TypeScript tells you where.
      </>
    ),
  },
  {
    title: 'Drop in the dashboard',
    status: 'today',
    label: 'SalesPage.tsx',
    code: `import { Dashboard } from '@tileloom/react';

<Dashboard
  dashboard={saved}
  dataSources={[revenue, orders, topProducts]}
  widgetTypes={widgets}
  context={{ storeId: currentStore.id }}
  onSave={(next) => api.saveDashboard(next)}
/>`,
    note: (
      <>
        Your users press Edit, add tiles, pick data and drag them around. You get plain JSON in{' '}
        <code>onSave</code>.
      </>
    ),
  },
  {
    title: 'Load what you saved',
    status: 'today',
    label: 'load.ts',
    code: `import { createDashboard, loadDashboard } from '@tileloom/react';

const json = (await api.getDashboard()) ?? createDashboard('Sales');
const result = loadDashboard(json); // upgrades old versions, then validates

if (result.ok) render(result.dashboard);
else console.error(result.errors);`,
    note: (
      <>
        Saved dashboards carry a version number. Older ones are migrated step by step, so an upgrade
        never strands your users' work.
      </>
    ),
  },
];

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Your data stays yours',
    body: 'tileloom never fetches or stores anything. You register data sources and keep the JSON wherever you like.',
  },
  {
    icon: Link2,
    title: 'Context bindings',
    body: 'A tile can say “use the current customer” instead of a hard-coded id, so one dashboard works on every page.',
  },
  {
    icon: Braces,
    title: 'Plain, versioned JSON',
    body: 'No code in the saved file, ever. Unknown widgets show a placeholder and are kept intact on save.',
  },
  {
    icon: Palette,
    title: 'Wears your theme',
    body: 'No palette of its own. It inherits your fonts and colours, or maps onto your shadcn tokens.',
  },
  {
    icon: Feather,
    title: 'Small',
    body: 'The core is about 4 kB minified and brotlied, plus Zod Mini. Charts load only the types you use.',
  },
  {
    icon: BookOpen,
    title: 'MIT and open',
    body: 'Built on TanStack, shadcn/ui, Tailwind, react-grid-layout, ECharts and Zod. Every decision is written down.',
  },
];

function StatusPill({ status }: { status: 'today' | 'planned' }) {
  return status === 'today' ? (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
      Works today
    </span>
  ) : (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-300">
      Planned
    </span>
  );
}

export function Landing() {
  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <a
        href="#demo"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        Skip to demo
      </a>
      <header className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-5">
        <a href="#top" className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span aria-hidden className="grid grid-cols-2 gap-0.5">
            <span className="size-2.5 rounded-[3px] bg-amber-400" />
            <span className="size-2.5 rounded-[3px] bg-sky-400" />
            <span className="size-2.5 rounded-[3px] bg-rose-400" />
            <span className="size-2.5 rounded-[3px] bg-emerald-400" />
          </span>
          tileloom
        </a>
        <nav className="ml-auto flex items-center gap-5 text-sm">
          <a href="#demo" className="hidden hover:underline sm:inline">
            Demo
          </a>
          <a href="#start" className="hidden hover:underline sm:inline">
            Get started
          </a>
          <Link to="/docs/$slug" params={{ slug: FIRST_DOC }} className="hover:underline">
            Docs
          </Link>
          <a href={STORYBOOK} className="hover:underline">
            Storybook
          </a>
          <a href={REPO} className="flex items-center gap-1.5 hover:underline">
            GitHub <ExternalLink size={14} aria-hidden />
          </a>
        </nav>
      </header>

      <main id="top">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-10 pb-20 md:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-stone-300 px-3 py-1 text-xs dark:border-stone-700">
              <span className="size-1.5 rounded-full bg-amber-500" /> On npm · MIT licensed · built
              in the open
            </p>
            <h1 className="text-5xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl">
              Let your users weave their own dashboards.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-stone-600 dark:text-stone-300">
              tileloom is an embeddable dashboard builder for React apps. You register your data and
              your widgets. Your users add tiles, pick what to show and drag them into place. You
              save the JSON however you like.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#demo"
                className="rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white hover:bg-stone-700 dark:bg-amber-300 dark:text-stone-900 dark:hover:bg-amber-200"
              >
                Play with the demo
              </a>
              <Link
                to="/docs/$slug"
                params={{ slug: FIRST_DOC }}
                className="rounded-full border border-stone-300 px-5 py-3 text-sm font-semibold hover:bg-white dark:border-stone-700 dark:hover:bg-stone-900"
              >
                Read the docs
              </Link>
            </div>
            <p className="mt-6 text-sm text-stone-600 dark:text-stone-300">
              Works with{' '}
              {FRAMEWORKS.map((framework) => (
                <span key={framework.id}>
                  <Link
                    to="/docs/$slug"
                    params={{ slug: framework.guide ?? 'frameworks' }}
                    hash={framework.guide ? undefined : framework.id}
                    className="font-medium text-stone-900 underline underline-offset-2 hover:text-amber-800 dark:text-stone-100 dark:hover:text-amber-300"
                  >
                    {framework.name}
                  </Link>
                  {', '}
                </span>
              ))}
              each with a tested example app.{' '}
              <Link
                to="/docs/$slug"
                params={{ slug: 'frameworks' }}
                className="font-medium text-stone-900 underline underline-offset-2 hover:text-amber-800 dark:text-stone-100 dark:hover:text-amber-300"
              >
                All frameworks
              </Link>
            </p>
          </div>
          <div className="flex justify-center">
            <HeroLoom />
          </div>
        </section>

        <section
          id="demo"
          className="scroll-mt-6 border-y border-stone-200 bg-white py-20 dark:border-stone-800 dark:bg-stone-950"
        >
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="text-3xl font-bold tracking-tight">One dashboard, any store</h2>
            <p className="mt-3 mb-8 max-w-2xl text-stone-600 dark:text-stone-300">
              These tiles run on tileloom's real query engine against three sample data sources.
              Each tile is bound to <code className="font-mono">storeId</code> from the page, so
              changing the store changes every tile.
            </p>
            <LiveDemo />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="text-3xl font-bold tracking-tight">Lay it out once</h2>
          <p className="mt-3 mb-8 max-w-2xl text-stone-600 dark:text-stone-300">
            Pick a screen size and watch the tiles rearrange. Add a few, remove a few.
          </p>
          <LayoutDemo />
        </section>

        <section
          id="start"
          className="scroll-mt-6 border-t border-stone-200 py-20 dark:border-stone-800"
        >
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="text-3xl font-bold tracking-tight">Get started</h2>
            <p className="mt-3 mb-10 max-w-2xl text-stone-600 dark:text-stone-300">
              Four steps from nothing to a dashboard your users can edit. The{' '}
              <Link to="/docs/$slug" params={{ slug: FIRST_DOC }} className="underline">
                docs
              </Link>{' '}
              have a version you can edit on the page.
            </p>
            <ol className="flex flex-col gap-12">
              {STEPS.map((step, index) => (
                <li key={step.title} className="grid gap-6 md:grid-cols-[18rem_1fr]">
                  <div>
                    <div className="mb-2 flex items-center gap-3">
                      <span className="grid size-8 place-items-center rounded-full bg-stone-900 text-sm font-bold text-white dark:bg-amber-300 dark:text-stone-900">
                        {index + 1}
                      </span>
                      <StatusPill status={step.status} />
                    </div>
                    <h3 className="text-xl font-semibold">{step.title}</h3>
                    <p className="mt-2 text-sm text-stone-600 dark:text-stone-400 [&_code]:font-mono [&_code]:text-[0.9em]">
                      {step.note}
                    </p>
                  </div>
                  <CodeBlock code={step.code} label={step.label} />
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-t border-stone-200 bg-white py-20 dark:border-stone-800 dark:bg-stone-950">
          <div className="mx-auto grid max-w-6xl gap-6 px-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div
                key={title}
                className="rounded-2xl border border-stone-200 p-6 dark:border-stone-800"
              >
                <Icon size={22} aria-hidden className="mb-4 text-amber-600 dark:text-amber-300" />
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">{body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-6 py-10 text-sm text-stone-500 dark:text-stone-400">
        <span>MIT licensed · tileloom contributors</span>
        <span className="flex-1" />
        <a href={`${REPO}#built-with`} className="hover:underline">
          Credits
        </a>
        <a href={`${REPO}/blob/main/ROADMAP.md`} className="hover:underline">
          Roadmap
        </a>
        <Link to="/docs/$slug" params={{ slug: FIRST_DOC }} className="hover:underline">
          Docs
        </Link>
        <a href={`${import.meta.env.BASE_URL}playground`} className="hover:underline">
          Playground
        </a>
      </footer>
    </div>
  );
}
