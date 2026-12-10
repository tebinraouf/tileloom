# Docs site plan

The documentation lives at <https://tebinraouf.github.io/tileloom/docs/> and ships with the
playground app (`apps/playground/src/docs`). This file is the plan the docs runs follow: what
exists, what comes next and the rules every page keeps.

## How the docs are built

- No docs framework. Pages are React components in `apps/playground/src/docs/pages`, listed in
  `docs/registry.ts`. The sidebar, the page filter and the previous/next links come from that
  list, so adding a page is one file plus one entry.
- One route, `/docs/$slug`. The shell is one lazy chunk and every page is another, so the
  landing page downloads none of it. `/docs` opens the first page.
- Examples are real files in `docs/examples`. A page imports the file twice: once as a component
  to run, once with `?raw` to show. The playground's typecheck compiles them, so shown code
  cannot drift from the API.
- Shared pieces are in `docs/components.tsx`: `DocPage` (title, lead, "On this page"), `H2`
  (heading with a link to itself), `Code` (copy button), `Demo`, `Steps`, `Table`, `Next`.
- An example with more than one file gets a folder in `docs/examples`, and its files import each
  other with the same relative paths a reader's `src/` would use (`./orders`, `./dashboard`).
- Deep links rely on `dist/404.html`, a copy of `index.html` that GitHub Pages serves for any
  unknown path.

## Patterns taken from other docs

Structure only, from the docs of TanStack, shadcn/ui, Tailwind CSS, Stripe, React and Vite:

- The first page gets you to something running, before any concepts (React's and Vite's "start
  here" pages).
- One task per guide, named for the task (Stripe, TanStack).
- A live preview next to the code that produces it, with a copy button (shadcn/ui, Tailwind).
- A sidebar grouped by what the reader is trying to do, with a filter (Tailwind, TanStack).
- "On this page" links and a link on every heading (all of them).
- Every page ends by pointing at the next one or two pages (React, Stripe).

## Rules for every page

1. Open with what the reader gets and a way to try it on the first screen.
2. Smallest working example first, then one step at a time, showing the result after each.
3. Full code with imports, copyable in one click. No elisions.
4. Explain why only where a reader would get stuck. Say what tileloom doesn't do.
5. End with `Next` links.
6. Before pushing: follow the page in a fresh project outside the repo using `pnpm pack`
   tarballs, and have a reviewer who hasn't seen the page do the same.

## Pages, in priority order

Status: **live** or **todo**. Work top to bottom, one page or improvement per run.

### Get started

| #   | Page                      | Status | Reader's goal                                        | Running by the end                                               |
| --- | ------------------------- | ------ | ---------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | Try it now (`try-it`)     | live   | See what tileloom is without installing anything     | An editable dashboard on the page; the same file in a Vite app   |
| 2   | Quickstart (`quickstart`) | todo   | Put a dashboard in my own app in about five minutes  | A dashboard reading from my API (or a mock) and saving somewhere |
| 3   | Installation (`install`)  | todo   | Know what to install, the peer deps and the CSS file | The packages installed and the stylesheet imported               |

### Core concepts

Each one is taught through one runnable example that grows step by step.

| #   | Page                                  | Status | Reader's goal                                                  | Running by the end                                     |
| --- | ------------------------------------- | ------ | -------------------------------------------------------------- | ------------------------------------------------------ |
| 4   | Data sources (`data-sources`)         | todo   | Understand `defineDataSource`, the three result shapes, params | Three sources (scalar, series, table) feeding widgets  |
| 5   | Widget types (`widget-types`)         | todo   | Know what a widget type is and how slots match shapes          | A dashboard using each built-in type                   |
| 6   | Dashboard JSON (`dashboard-json`)     | todo   | Read and write the saved format by hand                        | A dashboard edited as JSON on the page, live           |
| 7   | Context bindings (`context-bindings`) | todo   | Make one dashboard work for every customer                     | A picker that drives bound params; a missing-key state |

| 7a | Filters and variables (`variables`) | live | Give viewers filters that several tiles share | A filter bar with all four types, kept across a reload |

Filters and variables was written first, out of order, because the filter bar and the wizard's
filter binding shipped in 0.4.0 and 0.5.0 with no page on the site. It sits after Context
bindings in the reading order; move its registry entry there when pages 4 to 7 exist. It covers
the Edit filters dialog (0.8.0) in its own section. If the dialog learns to reorder filters, or
a prop to hide it appears, update that section and the first item under "What variables don't
do".

Actions (`@tileloom/core/actions`, 0.6.0) and the form tile that runs one (`formWidget`, 0.7.0)
have no page yet. That guide (`actions`, in Guides) is the next run's work, ahead of the
Quickstart: a shipped feature with no page comes before new pages. Until then the README and the
Storybook guide cover them.

### Guides

| #   | Page                                       | Status | Reader's goal                                    | Running by the end                                             |
| --- | ------------------------------------------ | ------ | ------------------------------------------------ | -------------------------------------------------------------- |
| 8   | Save and load dashboards (`save-and-load`) | todo   | Persist dashboards and load them safely          | localStorage, then a fake API with a failing save              |
| 9   | Connect a real API (`connect-an-api`)      | todo   | Write sources for REST, with abort and errors    | A source calling a public API, with error and retry            |
| 10  | Add a custom widget (`custom-widget`)      | todo   | Build a widget type with options                 | A custom widget that shows up in the wizard                    |
| 11  | Theme with your tokens (`theming`)         | todo   | Make the dashboard match my app, light and dark  | A token editor that restyles a live dashboard                  |
| 12  | Edit mode and undo (`edit-mode`)           | todo   | Control the mode, autosave, permissions          | Controlled `mode`, `onChange` autosave, read-only users        |
| 13  | Accessibility (`accessibility`)            | todo   | Know what works with keyboard and screen readers | Keyboard move/resize walkthrough; `labels` in another language |
| 14  | Migrate a saved dashboard (`migrations`)   | todo   | Upgrade old saved JSON                           | An old dashboard loaded through `loadDashboard`                |

### Frameworks

One guide per framework, written from its example app in `examples/` (decisions 87 to 92 in
`docs/decisions.md`). A guide stays **todo** until its example exists and is green in CI: the
feature pipeline builds the examples, and a weekly agent keeps them on current framework
versions. Each guide opens with the one command that copies the example, then walks through its
files: where data sources run, how the dashboard is loaded and saved on the server, and how the
signed-in user reaches the context. Once the first of these is live, move this group up to sit
right after Get started, and add a "Works with" row of framework links to the landing page.

| #   | Page                                   | Status | Reader's goal                               | Running by the end                                                                                |
| --- | -------------------------------------- | ------ | ------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| F1  | Next.js (`nextjs`)                     | todo   | Put a dashboard in an App Router app        | `examples/next` running, saving through a server action                                           |
| F2  | TanStack Start (`tanstack-start`)      | todo   | Put a dashboard in a TanStack Start app     | `examples/tanstack-start` running, with server functions                                          |
| F3  | React Router (`react-router`)          | todo   | Put a dashboard in a React Router 7 app     | `examples/react-router` running, with loaders and actions                                         |
| F4  | Vite (`vite`)                          | todo   | Put a dashboard in a single-page app        | `examples/vite` running against its small server                                                  |
| F5  | Is tileloom for you? (`is-it-for-you`) | todo   | Decide in two minutes whether tileloom fits | A plain comparison with a grid library, embedded BI and internal-tool builders, and the live demo |

F5 needs no example and can be written now. Say plainly when another kind of tool fits better.

### Reference

| #   | Page                            | Status | Reader's goal                     | Running by the end                             |
| --- | ------------------------------- | ------ | --------------------------------- | ---------------------------------------------- |
| 15  | Widgets gallery (`widgets`)     | todo   | Pick a widget and see its options | Every built-in widget live, options switchable |
| 16  | API reference (`api`)           | todo   | Look up a prop, function or type  | Each entry with a short runnable snippet       |
| 17  | Recipes (`recipes`)             | todo   | Copy a solution to a common need  | Short complete examples                        |
| 18  | Troubleshooting and FAQ (`faq`) | todo   | Fix a problem fast                | Each answer with the fix as code               |

Changelog and roadmap stay on GitHub; the sidebar links to them.

## Improvements to the shell

Do one of these in a run when it matters more than the next page.

- [ ] (Do this one next: decision 97.) Write `dist/docs/<slug>/index.html` for each page at build time, so deep links answer with
      200 instead of the 404 fallback (search engines skip 404 pages) and each has its own
      title and description.
- [ ] A social preview image and Open Graph tags for the site (decision 97).
- [ ] Link GitHub Discussions from the docs sidebar as the place to ask questions (decision 98).
- [ ] Syntax colors in code blocks, without `dangerouslySetInnerHTML` (the lint rule forbids it)
      and without a heavy dependency.
- [ ] A light/dark switch for the docs, so readers can see a dashboard follow the host theme.
- [ ] Share one copy of tileloom's stylesheet between the site and the examples (the Try it page
      loads a second 4 kB gzipped copy because the example imports it, as a reader's app would).
- [ ] Move the landing page's "Get started" snippets to type-checked example files, or replace
      that section with a link to the Quickstart once it exists.
- [ ] Point the Storybook MDX guides at the docs pages that replace them.
- [ ] Storybook shows the Markdown tables in `docs/storybook/data-sources.mdx` and
      `variables.mdx` as raw pipe text, because MDX has no GFM tables without `remark-gfm`.
      Rewrite them as JSX `<table>`s, or move their content to the docs pages and link there.

## Done

- 2026-12-10: Docs shell (route, sidebar with filter, mobile menu, skip link, heading links, "On
  this page", copy buttons, previous/next) and the Try it now page. Landing page links to the
  docs and no longer calls shipped features "coming in 0.1.0".
- 2026-12-10: Filters and variables page (three runnable steps: one select filter, all four
  types with the wizard binding, filters kept in localStorage). Storybook's variables guide no
  longer says the wizard can't bind to variables.
- 2026-12-10: Filters and variables page covers the Edit filters dialog: a walkthrough that adds
  a filter in the live demo and binds a new bar chart to it in the wizard, and what the dialog
  can't do.
