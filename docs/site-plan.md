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
- Each page's title, summary and slug live in `docs/meta.ts`, which imports nothing; its
  component is in `PAGES` in `docs/registry.ts`. Adding a page is an entry in both.
- The build writes `dist/docs/<slug>/index.html` for every page in `meta.ts` (the
  `docsPages` plugin in `vite.config.ts`, using `docs/static-html.ts`): the built
  `index.html` with the page's own title and description. It also writes
  `dist/playground/index.html` (the site's own head), so `/playground` answers 200 too. GitHub Pages answers a deep link with
  200 from that file, after redirecting `/docs/<slug>` to `/docs/<slug>/`. The router accepts
  both. `dist/404.html`, a copy of `index.html`, still catches every other path.
  `tests/docs-html.test.ts` checks the head each file gets.
- `DocsLayout` keeps the tab's title and the meta description in step with the page as the
  reader moves around, and puts the site's own back when they leave the docs.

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

### Frameworks

Owner's priority (2026-12-11): the site must show clearly which frameworks tileloom works with,
each with a demo, copyable snippets and a full example. This group comes right after Get started
and before every other todo page. Work it in this order: F0, F4 and F5 now; then each of F1 to
F3 on the first docs run after its example is green in CI on main, ahead of any other page. Only
fixing docs that no longer match the code comes first.

A framework counts as supported only when its folder under `examples/` builds and passes the
smoke test in CI (decisions 87 to 92 in `docs/decisions.md`). Never list one before that, on
any page.

Every framework guide (F1 to F4) has, in this order:

1. **What you get**, in two lines, and a **live demo** on the first screen: the example's
   dashboard running in the page, built from the example's own `shared/` files with an
   in-memory store in place of its server. Say in one line that the real example runs these
   on the server.
2. **Run the example**: the `npx degit tebinraouf/tileloom/examples/<name>` command, then
   install and start, and an "Open in StackBlitz" link
   (`https://stackblitz.com/github/tebinraouf/tileloom/tree/main/examples/<name>`). Before
   shipping the link, open it and confirm the example boots there; if it doesn't, leave the
   link out and say why in this file.
3. **Add tileloom to an existing app**: the fewest steps from a fresh app made with the
   framework's own starter (install, the stylesheet import, where `<Dashboard>` goes, one data
   source, saving). Follow them yourself in a fresh project made with that starter.
4. **How the example works**, file by file, for the files that are about the framework: where
   data sources run, how the dashboard is loaded and saved on the server, how the signed-in
   user reaches `context` and decides which actions are registered, and where the client
   boundary is. Show each file as code imported from `examples/<name>/...` with `?raw`, so the
   page shows exactly what CI tests. Never retype example code into the page.
5. **Troubleshooting** for that framework: hydration warnings, `'use client'`, stylesheet
   order, and anything a reviewer stumbled on.
6. **Next** links to the other framework guides and to Save and load.

| #   | Page                                   | Status | Reader's goal                                  | Running by the end                                                                                     |
| --- | -------------------------------------- | ------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| F0  | Frameworks (`frameworks`)              | live   | See at a glance which frameworks tileloom fits | A table of supported frameworks with the versions CI tests, what each example shows, and their links   |
| F4  | Vite (`vite`)                          | live   | Put a dashboard in a single-page app           | `examples/vite` running against its small server, or tileloom added to a new `npm create vite` app     |
| F5  | Is tileloom for you? (`is-it-for-you`) | live   | Decide in two minutes whether tileloom fits    | A plain comparison with a grid library, embedded BI and internal-tool builders, and the live demo      |
| F1  | Next.js (`nextjs`)                     | live   | Put a dashboard in an App Router app           | `examples/next` running, saving through a server action, or tileloom added to a new Next.js app        |
| F2  | TanStack Start (`tanstack-start`)      | todo   | Put a dashboard in a TanStack Start app        | `examples/tanstack-start` running, with server functions, or tileloom added to a new Start app         |
| F3  | React Router (`react-router`)          | todo   | Put a dashboard in a React Router 7 app        | `examples/react-router` running, with loaders and actions, or tileloom added to a new React Router app |

F5 sits second in the sidebar, under Get started, because a reader deciding whether to use
tileloom comes before one choosing a framework. Its first screen reuses `ExampleDashboard`. Its
download sizes were measured in a new `npm create vite` app with packed 0.11.0 tarballs on
2026-12-15 (one KPI tile: 136 kB gzipped first file; a line chart adds ECharts, 176 kB gzipped,
in its own file). Measure again when a release changes the bundle, and drop "pie,
area, scatter" from its table and the "Later" items from "What tileloom does not do" as they
ship.

F0 lists only frameworks whose example is green, and grows as F1 to F3 ship. Take its versions
from the examples' `package.json` files at build time, so the table can't fall out of step
with what CI tests. F5 needs no example. Say plainly when another kind of tool fits better.

With F0, also ship a "Works with" row on the landing page, near the top: the supported
frameworks' names as text links to their guides, plus a link to F0. Names only, no logos.

F0 shipped on 2026-12-11 with Vite, Next.js and TanStack Start, and React Router was added the
same day once its example was green. Notes for the guides that follow:

- The list of supported frameworks is `FRAMEWORKS` in `docs/registry.ts`. The F0 tables and the
  landing page's "Works with" row both come from it, so adding React Router is one entry there
  plus its details in `FrameworksPage.tsx`.
- Until a framework's guide exists, its name on the landing page and in F0's first table links
  to its heading under "Run an example" on F0. When a guide ships, point both at the guide and
  add it to F0's Next links.
- A fifth framework is one entry in `FRAMEWORKS`, one in `DETAILS`, and the counts and lists
  written out in F0's prose: "Four setups", the folder names after the first command block, the
  sentence about port 3000, "In all four" and the bullet about server rendering.
- The live demo is `docs/examples/frameworks/ExampleDashboard.tsx`. It imports
  `examples/vite/shared` (catalog, sales, session, starter dashboard) and calls the sales
  functions directly where an example would fetch from its server. `handlers.ts` and
  `dashboard-store.ts` use Node's file system and can't run in the page. Reuse this component
  as the first-screen demo of F1 to F4.
- The playground's `tsconfig.json` and `vite.config.ts` make `zod` and `@tileloom/core` resolve
  from the playground for files under `examples/`, which have no `node_modules` in the
  workspace. Showing an example file with `?raw` needs none of that.
- The Vite guide (F4) shipped on 2026-12-12 and is the model for F1 to F3. Its "Add tileloom to
  a Vite app" files are in `docs/examples/vite` (a JSON file in `public/`, two data sources, the
  dashboard, `App.tsx` in two steps, a `vite.config.ts` with a proxy). It shows the example's
  browser files with `?raw` and links to the server files on GitHub. A framework's entry in
  `FRAMEWORKS` has `guide`, the slug of its page: set it when the guide ships and the landing
  page and F0 link there. `H3`, `LINK` and `EXAMPLE_DEMO_STYLE` are shared for the guides.
- The Next.js guide (F1) shipped on 2026-12-14. Its "Add tileloom to a Next.js app" files are in
  `docs/examples/next` (a route handler, two data sources, then `step1/` and `step2/`, each with
  `page.tsx` and `sales-dashboard.tsx`; step 2 adds an in-memory `dashboard-store.ts` and a
  `save-dashboard.ts` server action). The step folders re-export `../sales` and `../dashboard`
  so the shown imports are the reader's `./sales`. The playground doesn't install Next.js, so
  `next-server.d.ts` declares `connection()`; the steps were run in a new
  `create-next-app@latest --yes` app (16.5.1) with packed tarballs. That starter turns on
  `cacheComponents`, which is why step 3 needs `<Suspense>` around `connection()`; if
  create-next-app's defaults change, run the steps again. Server-side code imports
  `@tileloom/core`, because `@tileloom/react` is `'use client'` (calling its `defineDataSource`
  on the server fails). There are no live demos of the steps: their data sources fetch
  `/api/sales`, which this site can't answer, so the page says what you should see.
- Things the Vite guide found that the other guides should check for their starter: whether the
  starter's CSS centers text, how many requests StrictMode shows in development, and the size
  of the first build.
- The Vite guide's "The build warns that a chunk is larger than 500 kB" (#chunk-size) was
  measured with 0.11.0 on 2026-12-15: after step 2 (KPI and line) the main file is 448 kB
  (140 kB gzipped) and ECharts 518 kB (176 kB gzipped) in its own file, which Vite warns about;
  after step 3 (bar added) ECharts splits into a shared 493 kB file plus two small ones and the
  warning goes away. F5 uses the same measurements.
- Fetching tile data on the server (`dashboardQueries` from `@tileloom/core/queries`, 0.10.0)
  is in `examples/next` and `examples/tanstack-start` since 2026-12-12 (decisions 183 to 187),
  and F0 says so in "What differs between them". F1 and F2 show it: the example's
  `server/data-sources.ts`, the page or loader that runs `dashboardQueries`, and the View Source
  check. Vite and React Router still fetch in the browser; if React Router starts prefetching,
  update F0's two sentences about it.
- Host CSS (0.11.0): Try it, Filters and variables, Forms and actions and the Vite guide say the
  starter's styles narrow the page and center the reader's own text. The Vite guide's
  troubleshooting has "Your page's h2 or button rules don't change the dashboard"
  (#element-rules, with the `:root .tl-root h2` rule). The 0.10.0 notes about centered tiles,
  the short row and the enlarged title were dropped on 2026-12-15, when 0.11.0 reached npm.
- No StackBlitz links yet. Tried again for `examples/vite` on 2026-12-12 with the same result. On 2026-12-11 `examples/vite` opened from the StackBlitz GitHub URL
  in headless Chromium stayed on "Mounting environment" and never booted, so it couldn't be
  confirmed. Each guide should try again in its own run, and add the link to F0 as well if the
  example boots.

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

### Guides

| #   | Page                                       | Status | Reader's goal                                    | Running by the end                                             |
| --- | ------------------------------------------ | ------ | ------------------------------------------------ | -------------------------------------------------------------- |
| 7b  | Forms and actions (`actions`)              | live   | Let viewers change data from a dashboard         | A form tile that adds an order, a refusal, a bound input       |
| 8   | Save and load dashboards (`save-and-load`) | todo   | Persist dashboards and load them safely          | localStorage, then a fake API with a failing save              |
| 9   | Connect a real API (`connect-an-api`)      | todo   | Write sources for REST, with abort and errors    | A source calling a public API, with error and retry            |
| 10  | Add a custom widget (`custom-widget`)      | todo   | Build a widget type with options                 | A custom widget that shows up in the wizard                    |
| 11  | Theme with your tokens (`theming`)         | todo   | Make the dashboard match my app, light and dark  | A token editor that restyles a live dashboard                  |
| 12  | Edit mode and undo (`edit-mode`)           | todo   | Control the mode, autosave, permissions          | Controlled `mode`, `onChange` autosave, read-only users        |
| 13  | Accessibility (`accessibility`)            | todo   | Know what works with keyboard and screen readers | Keyboard move/resize walkthrough; `labels` in another language |
| 14  | Migrate a saved dashboard (`migrations`)   | todo   | Upgrade old saved JSON                           | An old dashboard loaded through `loadDashboard`                |

Forms and actions was written out of order because actions (0.6.0) and the form tile (0.7.0)
shipped with no page on the site. Its three demos share one in-memory order list, so an order
placed in one demo shows in another only after that demo reloads its tiles. Update the page's
"What actions don't do" list when the roadmap's row actions or optimistic updates ship. Host
input components (0.10.0) have their own section, "Use your own inputs", with a fourth demo
whose components are in `docs/examples/actions/inputs.tsx`. Since 0.11.0 the built-in input
follows `z.email()`, `z.url()` and `z.iso.date()` (the "What the form shows" table says so);
`z.iso.datetime()` stays a text box.
"Draw the filter bar with your inputs" (a fifth demo, `Step5.tsx` and `select.tsx`) covers the
filter bar and the editing dialogs. Its last list says Edit filters' Type and Default
dropdowns and default dates use the map (0.11.0) and the Choices box and Auto-refresh dropdown
don't; update it when those change.
"One component for several field types" (a sixth demo, `Step6.tsx` and `box-input.tsx`) covers
`InputProps.kind` (0.11.0).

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

- [ ] A `sitemap.xml` and `<link rel="canonical">` for the docs pages (decision 97). The page
      files exist since 2026-12-14; GitHub Pages answers `/docs/vite` with a redirect to
      `/docs/vite/`, so a canonical URL would tell search engines which one to keep.
- [ ] An unknown path outside `/docs/` (`/tileloom/nope`, `/tileloom/docs/vite/nope`) shows the
      router's bare "Not Found" with no header or way back (found by the 2026-12-14 review).
      Give the root route a `notFoundComponent` that links to the landing page and the docs.
- [ ] The playground's tab title and description are the landing page's, and it has no `h1`
      or link back to the docs. Give it its own head (in the built file too) and a docs link.
- [ ] `/docs#heading` drops the hash when it sends you to the first page, and the sidebar and
      previous/next links have no trailing slash, so a new tab costs a 301 on GitHub Pages.
      Decide one URL shape with the canonical item above. (2026-12-14 review.)
- [ ] The live demo's "Signed in as" select (`ExampleDashboard`) is cut off at 360px: "Demo
      Manager (may edit and log sales" loses its end (2026-12-15 review). Shorten the option
      labels or let the control wrap.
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
- [ ] Make the "run it in your own project" steps match across Try it, Filters and variables,
      Forms and actions and the Vite guide: the same words for create-vite's three questions,
      the Node version in the Vite guide's step 1, and a folder name other than `my-dashboard`
      for the Vite example (found by the 2026-12-14 review).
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
- 2026-12-11: Forms and actions page (three runnable steps: a form tile that adds an order; a
  refusal with `ActionError`, a crash and a confirmation; an input bound to a filter, plus a
  walkthrough that adds a second form in the wizard) and `runAction` outside a dashboard. The
  README and Storybook's actions guide link to it.
- 2026-12-11: Frameworks page (F0): the supported frameworks with the versions their examples
  run on, read from the examples' `package.json` files at build time; the command that copies
  and runs each example; the examples' shared dashboard running live on the page with a
  manager/viewer switch; and what differs between the frameworks. The landing page has a "Works
  with" row.
- 2026-12-11: React Router joined the Frameworks page and the landing page's "Works with" row,
  after its example passed the smoke test on main and its command block ran from npm in a
  scratch folder.
- 2026-12-12: Vite guide (F4): the example's dashboard live, the commands that run the example,
  three steps that add a dashboard to a new Vite app (data from a request, then editing and
  saving to localStorage) with a dev proxy for a real API, the example's browser files shown
  from the files CI tests, and troubleshooting checked in a scratch project. The landing page
  and the Frameworks page link Vite to it.
- 2026-12-12: Forms and actions covers `inputComponents` (0.10.0): a fourth demo with a stepper
  and a date input from a file the reader writes, the keys and formats, and what a component has
  to do. The page no longer says you can't use your own inputs.
- 2026-12-13: Frameworks page matches the examples again: Next.js and TanStack Start fetch the
  tiles' data on the server (a "Data in the first response" section, the View Source check, the
  smoke test's scripts-off check), and the port-3000 examples say to open the address the
  terminal prints, with the command for another port.
- 2026-12-13: Forms and actions covers the filter bar and the editing dialogs drawn with
  `inputComponents`: a fifth demo with a select of the reader's own in the filter bar and the
  form, which keys the bar uses, and what stays built-in. The page no longer says the bar keeps
  tileloom's inputs.
- 2026-12-13: Forms and actions matches 0.11.0's form tile and input components: the first
  demo's steps click Create order after the field message clears as the value is fixed, and a
  sixth demo draws text and number fields with one component that switches on `kind`.
- 2026-12-14: Docs match 0.11.0's host CSS changes (text alignment, the `md` row, page element
  rules): the four pages that replace the Vite starter's `src/index.css` give the reasons that
  still hold, and the Vite guide's troubleshooting covers centered tiles and the short row on
  0.10.0 and the starter's `h2` rule on both versions.
- 2026-12-14: Each docs page is a real HTML file in the build (`docs/<slug>/index.html`) with
  its own title and description, so a deep link answers 200 instead of the 404 fallback, and the
  tab's title follows the page as you move around the docs.
- 2026-12-14: Is tileloom for you? (F5): the example dashboard live on the first screen with three
  things to try, when tileloom fits, a table of when a grid library, an embedded BI tool or an
  internal-tool builder fits better, what tileloom doesn't do, what it adds to an app (packages,
  measured download size, tested frameworks), and the command that runs the Vite example.
- 2026-12-14: Next.js guide (F1): the example's dashboard live, the commands that run the
  example and what to try (the View Source check first), three steps that add a dashboard to a
  new `create-next-app` app (a route handler and a client component, then saving through a
  server action and reading it back in a server component under Cache Components), the example's
  Next.js files shown from the files CI tests, and troubleshooting for the errors a reader hits
  (missing `'use client'`, `defineDataSource` on the server, `connection()` outside
  `<Suspense>`, a static page). The landing page, the Frameworks page and the Vite guide link to
  it. Is tileloom for you? no longer says the grid is drawn with react-grid-layout (decision
  197: only moving and resizing use it). Long file labels on code blocks wrap at 360px.
- 2026-12-15: Docs match 0.11.0 on npm: no more 0.10.0 notes on Try it, Filters and variables,
  Forms and actions and the Vite guide; the Vite guide's troubleshooting explains element rules
  and the chunk warning with sizes measured on 0.11.0 (ECharts in its own file); Is tileloom for
  you? gives the 0.11.0 sizes and range; Forms and actions says the built-in input follows email,
  URL and date formats and that Edit filters' dropdowns and default dates use the input map.
- 2026-12-15: The Vite guide matches the example's new failure notice (decisions 202 and 203):
  the troubleshooting entry for `vite preview` now quotes "Is the example's server running?",
  covers Try again under `npm run dev` and a static host, and the `App.tsx` and `api.ts`
  descriptions say what the page does when `/api/` fails or answers HTML.
