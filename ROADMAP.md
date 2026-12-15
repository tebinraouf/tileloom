# Roadmap

Work happens top to bottom. Each item ships with tests, docs and a changeset, and `pnpm verify`
passes before it's committed. Check an item off in the same commit that finishes it.

## 0.1.0

### Foundation

- [x] pnpm monorepo, tsup builds (ESM, CJS, types), exports maps
- [x] Tailwind theme with `tl:` prefix and `--tl-*` tokens, compiled to `styles.css`
- [x] CI: format, lint, build, typecheck, tests with coverage, package checks, size budgets
- [x] Changesets with generated changelogs and GitHub Releases
- [x] Community files: contributing guide, security policy, issue and PR templates
- [x] Storybook (React + Vite) with Tailwind, deployed to GitHub Pages with the playground

### Core (`@tileloom/core`)

- [x] Result shape types and zod schemas: `scalar`, `series`, `table`
- [x] Data source definition and registry
- [x] Widget type definition (named input slots, options schema) and registry
- [x] Dashboard definition schema (v1) with `validateDashboard`
- [x] Migration helper (`migrateDashboard`) and the migration registry
- [x] Context binding resolver (`{ $ctx, default }`) with clear errors for missing keys
- [x] `executeQuery`: resolve bindings, validate params, call the source with an abort signal, tag the result
- [x] Layout helpers: derive smaller breakpoints from `lg`, place a new widget in free space
- [x] Write `docs/core-types.md` summarizing the public core API for maintainer review. Work
      continues meanwhile; review feedback is applied before 0.1.0.

### React (`@tileloom/react`)

- [x] `<Dashboard>` in view mode: render from JSON, unknown-widget placeholder
- [x] `useWidgetData` on TanStack Query: params resolved from context, refresh interval, abort
- [x] Widget chrome: title, loading, error, empty, refresh button
- [x] Theme follows the host page (no built-in palettes, see decision 29; dark via the host's `.dark` or `data-theme="dark"`), `labels` prop for all strings
- [x] Edit mode: drag, resize, remove, Save/Cancel, `onSave`/`onChange`, editor state in TanStack Store
- [x] Keyboard move and resize with live-region announcements
- [x] Add-widget wizard: type, data source per slot, generated config form (TanStack Form), placement
- [x] Context binding UI in the wizard, driven by `contextSchema`
- [x] Lazy-load edit-mode code so view-only dashboards don't download it

### Widgets (`@tileloom/widgets`)

- [x] KPI card (value, optional target slot, delta)
- [x] Line chart (ECharts, tree-shaken, own entry point)
- [x] Bar chart (ECharts, own entry point)
- [x] Table (TanStack Table, virtualized with TanStack Virtual)
- [x] List (virtualized)
- [x] Storybook stories for every widget and its loading, error and empty states

### Playground and docs

- [x] Playground: mock data sources, one using context bindings, localStorage persistence
- [x] README quickstart, copied from a file that's type-checked in CI
- [x] Storybook MDX guides: data sources, widget types, context bindings, theming, migrations
- [x] Prepare the 0.1.0 release (changeset, release checklist). Publishing waits for the
      maintainer's go-ahead.

### Gaps found before release

- [x] Remove TanStack Pacer, which was installed and credited but never used
- [x] Undo and redo in edit mode (TanStack Store)
- [x] Edit an existing widget: reopen the wizard filled in from it

## Next

Worked through top to bottom. Releases go out on Tuesdays and Fridays
([decision 93](docs/decisions.md)).

Adoption comes first (decisions 87 to 98):

- [x] Start the `@tileloom/react` and `@tileloom/widgets` builds with `'use client'`, so
      `<Dashboard>` can be imported into a Next.js server component. Core's build stays without
      it. A test reads the built files and fails if the line is missing (decision 88)
- [x] Let `@tileloom/react` be imported into a Next.js server component when the bundler is
      webpack: name the re-exports of `@tileloom/core` and `@tileloom/core/actions` in the
      entry instead of `export *`, which webpack rejects in a client boundary ("unsupported to
      use "export \*" in a client boundary"). The owner chose this and raised the initial-load
      budget to 14.5 kB for it (decision 99). A test fails if the entry goes back to `export *`
      or if a core export is missing from it
- [x] Render a dashboard on the server without an error, a warning or a hydration mismatch, on
      React 18 and 19: tile frames and loading states from the server, data in the browser. A
      test renders `<Dashboard>` with `renderToString` and hydrates it (decision 89)
- [x] `examples/vite`: the shared example dashboard as a Vite single-page app with a small
      server, plus the CI job that builds every folder under `examples/` against the packages
      from the same commit and runs its browser smoke test (decisions 90, 91)
- [x] `examples/next`: the same dashboard on the Next.js App Router. Data sources call route
      handlers, the saved dashboard is loaded in a server component and saved with a server
      action (decision 91)
- [x] `examples/tanstack-start`: the same dashboard on TanStack Start. Data sources call server
      routes, the saved dashboard is loaded in a route loader through a server function and
      saved with a server function (decisions 91, 130)
- [x] `examples/react-router`: the same dashboard on React Router 7 in framework mode with
      loaders and actions. Data sources call resource routes, the saved dashboard is loaded in
      a route loader and saved with the route's action through a fetcher (decisions 91 and 138
      to 143)
- [x] README: a "Works with" section naming the frameworks whose example is green, with the
      versions table and links to the examples; the stability policy and the 1.0 bar (decision
      94); a link to GitHub Discussions; and npm keywords and descriptions for the three
      packages (decisions 87, 97, 98)
- [x] Fetch widget data on the server, the library half: `dashboardQueries` in the new
      `@tileloom/core/queries` entry lists a dashboard's queries so a host can prefetch them
      into its own `QueryClient`, and `<Dashboard>` shows data that is already in the
      `queryClient` it is given on its first render, on the server too (decisions 89, 147 to 151)
- [x] Fetch widget data on the server, shown in `examples/next` and `examples/tanstack-start`;
      the smoke test requires the data in the server's HTML and no data request on the first
      load (decisions 89, 152, 183 to 187)

Then features:

The app layer (decisions 169 to 182). Built in the owner's session; the scheduled pipeline skips
this list. It takes in the app-level state list below (decision 180):

- [x] Design `defineApp`'s types against a written-out CRM spec (`apps/crm`): entities,
      resources, pages, state and nav, checked by TypeScript and again at runtime for JSON specs.
      Blocks and actions join the spec with their items below (decisions 170, 171, 173)
- [x] `@tileloom/app` package with its own size budgets (decision 177): the spec 2.25 kB, the
      React runtime 8.5 kB, which loads the dashboard renderer only for a dashboard page
- [x] The entity contract (`list`, `get`, `create`, `update`, `remove`) and the query plan with
      declared capabilities: a source names the parts it answers and tileloom runs the rest
      (decisions 161, 175). The rest runs on the main thread; a worker is left for later
- [x] Default list, detail and edit pages from an entity, each replaceable (decision 171)
- [x] State scopes (`app`, `page`, URL) and router adapters (decisions 114, 173): TanStack
      Router and the browser's history ship; Next.js and React Router are recipes in the README
- [x] Actions with entity invalidation and optimistic updates (decision 174)
- [x] Typed React blocks and pages as the escape hatch (decision 178)
- [x] Editable pages saved through the storage adapter (decisions 112, 172)
- [x] The CRM on TanStack Start with over a million seeded rows and two roles (decision 179),
      driven in Chromium by CI. It's in `apps/crm` until `@tileloom/app` is on npm, because an
      example installs from npm
- [x] The catalog and its generated prompt (decision 176): `@tileloom/app/catalog`
- [x] `@tileloom/mcp`: read the catalog, validate a spec, preview pages, run migrations
      (decision 176). Previews are text, page by page

Performance at 10 million rows (decisions 161 to 167). Built in the owner's session; the
scheduled pipeline skips this list:

- [x] Thin line charts to 1,000 points per line with LTTB, keeping gaps (decision 165)
- [ ] Sample the development result check and turn off structural sharing for large results
      (decision 166)
- [ ] A CI gate that renders every widget with 10 million rows: no main-thread block over
      100 ms, first paint under 500 ms, under 500 MB (decision 164)
- [ ] Widget requests (rows window and sort, point count, aggregate), with a Web Worker answering
      for sources that can't (decision 161)
- [ ] Tables returned as columns of typed arrays (decision 162)
- [ ] Data sources from `queryOptions` and server functions, and inferred result shapes
      (decision 163)

App-level state (decisions 111 to 122). Built in the owner's session; the scheduled pipeline
skips this list:

- [x] One TanStack Store per dashboard with named actions, replacing the editor store and the
      filter store in `Dashboard.tsx` (decision 118)
- [x] `createTileloom` and its `Provider` (decision 111): folded into `defineApp` and
      `AppProvider` (decision 180)
- [ ] `useDashboard(selector)`, reading a dashboard's store from the provider (decision 117).
      Waits for a user who needs it (decision 188)
- [x] The storage contract, revisions and `DashboardConflictError`, `localStorageAdapter` and
      `httpAdapter`: `@tileloom/app/storage` (decisions 112, 113)
- [x] Dashboard pages loading and saving through the adapter, with the conflict notice and the
      `beforeunload` guard (decisions 112, 113, 115)
- [x] `initialDashboard` for server rendering (decision 119): `dashboards.initial`
- [x] `useDashboards()` (decision 116)
- [x] `filtersInUrl` with Next.js, TanStack Router, React Router and `history` adapters
      (decision 114): a dashboard view's option, through the app's router adapters
- [ ] Rewrite the examples on the new API, keeping a before-and-after in the docs (decision 122).
      After `@tileloom/app` is published (decision 189)

- [x] Every built `.js` and `.cjs` file in the three packages ended with two identical
      `//# sourceMappingURL` lines, written by tsup's `treeshake` step and by tsup itself (not
      by `scripts/add-use-client.mjs`). `scripts/dedupe-source-map-comment.mjs` now removes the
      extra one after tsup, and `tests/build-output.test.ts` fails on a duplicate in any built
      file (decision 153)

- [x] Property-based tests with fast-check for core: dashboard validation and migrations,
      layout placement, context bindings (OpenSSF Scorecard counts these as fuzzing)
- [x] Attach the packed tarballs to each GitHub Release with SLSA build provenance
      (`actions/attest-build-provenance`), so Scorecard's Signed-Releases check passes
- [x] Dashboard variables in core ([decisions 32, 33, 36](docs/decisions.md)): a `variables`
      list in the dashboard JSON (text, number, select, date range), the `{ "$var": name }`
      binding resolved apart from `$ctx`, and schema version 2 with a migration from 1
- [x] Filter bar above the grid that sets variables, with `initialVariables` and
      `onVariablesChange` (decisions 34, 35)
- [x] Bind params to a dashboard's variables in the wizard
- [x] Declare and edit a dashboard's variables in edit mode (an "Edit filters" dialog), built
      to its existing design. The owner chose a lazy chunk of its own for the dialog, loaded
      when "Edit filters" is opened, with its own size-limit entry of about 4.5 kB. The wizard
      chunk keeps its 8 kB budget (decision 72)
- [x] Actions registry in core (decisions 37, 39, 40, 41): `inputSchema`, `run`, `invalidates`,
      `confirm` and `ActionError`
- [x] Patch release for the actions registry before the form tile builds on it: split
      `ActionOutcome`'s shared `invalid`/`rejected` member in two so an if/else chain narrows,
      move `runAction`'s destructuring of its options inside the `try` so a missing argument
      resolves to `error`, return a copy of `invalidates` on success, and reflow the README's
      Actions paragraph (decision 73). The form tile reached main first, in v0.7.0, on a run
      that started before this item was added, so this patch also updates `FormTile.tsx`
- [x] The tables in the Storybook data sources and variables guides show as raw pipe text.
      Rewrite them as lists, as the actions guide does, without adding remark-gfm (decision 73)
- [x] Form tile widget that runs an action (decision 38), with inputs bound to `$ctx` or `$var`
- [x] Host-supplied input components for generated forms (decision 42)
- [x] Host input components in the filter bar, the Edit filters dialog and the dashboard
      settings dialog, which keep tileloom's own inputs (decision 160). The Edit filters chunk
      has about 40 B of its budget left
- [x] Host input components for the rest of Edit filters: the Type and Default dropdowns use
      the `select` component and the default dates the `date` component, with the Edit filters
      chunk's budget raised to 4.75 kB (decision 200). Choices stays built-in: a host `text`
      component is one line and would lose the newlines between choices
- [ ] A host input for the Edit filters Choices box. It needs either a multi-line format that
      a host `text` component can draw, or a row editor with one box per choice. Which one is
      the owner's call, and it may need room in the Edit filters chunk (decision 200)
- [x] The `@tileloom/react initial load` budget counts what a view-only dashboard without a
      form tile downloads: `index.js` and the files it imports statically, worked out from the
      built files, with a 13.25 kB limit. The chunk the wizard, the form tile and Edit filters
      share has its own 1.25 kB entry. The two limits add up to the 14.5 kB of decision 99
      (decision 168)
- [x] Host input components, test gaps found in review: the wizard test for a slow download
      now fails if a field is swapped after it rendered; a wizard test covers a failed
      download, and that the next opening tries again; a test covers the own-property check
      on the misnamed-key message; and the `tests/build-output.test.ts` comment no longer says
      every dashboard downloads each `chunk-*` file
- [x] Host input components, follow-ups: the source comments in `HostFilter.tsx` and
      `wizard/HostField.tsx` now tell a chunk in the initial load from a shared lazy chunk; the
      Edit filters slow-download tests (`dialogs.slow-inputs.test.tsx`) fail when the `useState`
      pin in `wizard/Field.tsx` or the one in `EditFiltersDialog.tsx` is removed; and
      `wizard/HostField.load.test.tsx` and `HostFilter.load.test.tsx` load the dashboard afresh
      in each test, so they pass with `--sequence.shuffle`
- [x] Give `InputProps` a top-level `kind`, so a component written for several field types can
      narrow `value` and `onChange` without a cast (decision 160)
- [x] The built-in input ignores a field's format: `z.email()` could be `type="email"` and
      `z.iso.date()` `type="date"` once the shared chunk has room (decision 160). Text fields
      with the format `email`, `url` or `date` get that input type, email and URL boxes get
      `dir="ltr"`, and the shared lazy chunks' budget went to 1.3 kB (decision 201)
- [x] Form tile loose ends found in review: a run that finishes after edit mode starts leaves
      the form filled in and "Working…" in the live region; an `ActionError` with no message
      and no field messages shows nothing at all; two identical form-level messages share a
      React key; and in the wizard a saved `$ctx` binding to a key that is no longer bindable
      shows as "Viewers fill it in" but is written back on save (data params have the same gap);
      and after a failed validation, fixing the field and clicking the submit button with the
      mouse does nothing the first time, because the message disappears on blur and the button
      moves up from under the pointer before the click lands (decision 193)
- [x] Set the dashboard title and refresh interval from edit mode
- [x] In a new Vite app the dashboard looks broken until the starter stylesheet is removed: the
      starter's `#root { text-align: center }` centers tile titles, values and the wizard's
      text, and the grid stops short of the Edit button's right edge. A dashboard should lay
      its own text out the same way whatever `text-align` the host page sets (found while
      following the docs' Try it now page in a fresh `npm create vite` project). `.tl-root` now
      sets `text-align: start`, which follows `dir="rtl"`. Grids of 6 or more columns round both
      edges of a tile, so the `md` grid fills the row (decisions 21 and 29)
- [x] A host's own element rules outside a cascade layer beat tileloom's layered utilities: the
      Vite starter's `h2 { font-size: 24px; margin: 0 0 8px }` makes the dashboard title and
      dialog headings 24px and lifts the title above the toolbar buttons, and an older starter's
      `button { padding: … }` restyles tileloom's buttons. Decide how tileloom keeps its own
      layout without raising specificity everywhere (found while fixing the host `text-align`
      item, 2026-12-13). One unlayered `all: revert-layer` rule at 0,2,0 hands every element
      with a `tl:` class back to tileloom's layers; custom widgets, input components and text
      links keep the page's styles, and the smoke tests add the starter's rules and compare
      (decision 194)
- [x] Host element CSS loose ends found in review (decision 194): `@tileloom/app`'s nav links
      showed the browser's default link style (blue, underlined) because the page's `a {}` rule
      no longer reached them. They now have `tl:text-inherit tl:no-underline`, and the CRM smoke
      checks their color, underline and weight. Decision 194 now says host react-grid-layout CSS
      reaches the grid and the drop placeholder; outside edit mode the dashboard draws no resize
      handles, so `unmarked()` in `scripts/examples/host-css.mjs` no longer allows them
- [x] In a right-to-left page (`dir="rtl"`) the KPI tile's change line reads "7.4%+ ↑" because
      the sign and arrow are reordered by the bidi algorithm, and the line chart's first y-axis
      label overlaps the first data point. The text starts at the right edge, but a reader of an
      Arabic or Hebrew app sees a garbled change line (found by the docs review of the host
      `text-align` fix, 2026-12-14). KPI numbers are now each in a `<bdi>`; charts draw left to
      right with their data's text isolated, and the legend moves to the top right (decision 195)
- [x] A new Vite app with one KPI tile and nothing else builds to a 537 kB JavaScript file (163
      kB gzipped), so Vite prints its "chunk larger than 500 kB" warning on the first build even
      with no chart widget. With a line chart it is 1,063 kB (343 kB gzipped). Say in the docs
      what is in that file, or make a KPI-only dashboard smaller (found writing the Vite guide,
      2026-12-12). The README's What your app downloads lists the file; line and bar charts
      download ECharts when the first one draws, so a KPI and line chart app's first file went
      from 1,063 kB to about 545 kB (decision 196). A KPI-only app still warns; see the next
      items
- [x] A view-only dashboard still downloads react-grid-layout's drag and resize code (about 68
      of its 90 kB). Moving view mode off it brings a KPI-only Vite app to about 468 kB, under
      the warning. Tried in December 2026: the first Edit must keep each tile's state (unsent
      form input, scroll position, focus), and the grid's right-to-left rule must survive
      Lightning CSS (decision 196). Decision 197: the drag and resize code loads at the first
      Edit, the tiles stay mounted through it, and a KPI-only Vite app's first file is 469 kB
- [ ] The built-in widgets' option schemas use zod's classic API (92 kB). zod/mini would bring a
      KPI-only app to about 413 kB, but it changes the exported types of `kpiOptionsSchema` and
      the others: owner decision. Apps that import `zod` themselves already share it
- [x] Replace tailwind-merge (31 kB) in tileloom's `cn`. Decision 199: `cn` joins classes
      without merging them, and each call site picks one of two clashing classes. A KPI-only
      Vite app's first file is 438 kB
- [x] In a right-to-left page built with Vite 8, tiles read left to right until the dashboard
      has measured its width (in a server-rendered page, until hydration). Lightning CSS
      rewrites `.tl-grid:dir(rtl)` into `:lang(ar, he, …)` selectors, which
      `<html dir="rtl" lang="en">`, a page without `lang`, and `dir` on a wrapper don't match
      (found designing decision 196, 2026-12-14). The grid sets no direction now and places
      tiles with a left margin, so they read in the page's direction from the first byte
      (decision 197)
- [x] `examples/vite` under `vite preview` says "This dashboard couldn't be loaded. version: A
      dashboard must be a JSON object." where it should say its server isn't running.
      `src/api.ts` takes the HTML that `vite preview` answers `/api/dashboard` with as a
      successful empty answer (found writing the Vite guide, 2026-12-12). A 2xx answer that
      isn't JSON is an error now, and the page says its server isn't running (decision 202)
- [x] In `examples/vite`, pressing "Try again" on the "Is the example's server running?" notice
      unmounts the button while it retries, so focus falls to the page. If the retry fails
      again, a keyboard user has to Tab back to the button (found in review, 2026-12-15). The
      button stays mounted while it retries, and focus goes to the heading when it works
      (decision 203)
- [ ] Next, TanStack Start: Try again on the load error loses focus to body (the error component
      remounts or the pending component replaces it); React Router: a repeat failure is silent;
      all three drop focus to body on success (found designing decision 203, 2026-12-15)
- [ ] `scripts/examples/smoke.mjs`, the Vite Try again step: poll for focus on the heading
      after a retry works (the focus comes from a passive effect), and check the button is
      still there before checking its focus, so a regression fails with a clear message
      rather than a 30 s timeout (found in review, 2026-12-15)
- [ ] In `examples/vite`, the "Is the example's server running?" notice tells you to use
      `npm start` after a build but not that it serves on http://127.0.0.1:3000, not on
      `vite preview`'s port. A reader who follows it and presses Try again on the preview's tab
      keeps seeing the notice (found reviewing the Vite guide, 2026-12-15)
- [ ] The KPI's small label under the value ("Last 7 days") is hard to read on a white page:
      about 3.8:1 contrast at 14px, under the 4.5:1 WCAG AA asks for
- [ ] A form field's message ("Required") is hard to read on a dark page. With no theme tokens
      set, the 12px red text has about 3.7:1 contrast on a dark background, under the 4.5:1
      WCAG AA asks for. On a white page it passes (found reviewing the docs, 2026-12-12)
- [ ] A line or bar chart prints an ECharts warning in the browser console of an app in dev
      mode (`Specified grid.containLabel but no use(LegacyGridContainLabel)`), which reads as
      if the developer set something up wrong
- [ ] On first paint a dashboard is briefly laid out for the wrong width, then corrects itself
      within about half a second: on a 360px phone the page scrolls sideways for that moment,
      and on desktop the last tile pokes past its container
- [ ] An app can't let people rearrange and add widgets without also letting them change the
      dashboard's filters. Edit filters shows for everyone who gets `canEdit`, and no prop hides
      it or limits it, so an editor can remove a filter that every tile reads. Found while
      documenting the dialog
- [ ] Copying an example gets you API-breaking minor versions without asking. The examples'
      `package.json` files ask for `@tileloom/*` as `>=0.8.2 <1`, so `npm install` in a copied
      example takes any 0.x release, while the README's Stability section tells readers a range
      like `^0.9.0` keeps them on one minor version until they ask (found by the docs review of
      "Is tileloom for you?", 2026-12-14)
- [ ] In the wizard, a data source param that the page's `context` provides starts on "A value
      set here" with an empty value, so pressing Next shows "Required". On the docs' example
      dashboard, a KPI on Revenue asks "Where store comes from" although every other tile reads
      the page's store. Start such a param on the page's value (found by the docs review of "Is
      tileloom for you?", 2026-12-14)
- [ ] Duplicate a widget in edit mode
- [ ] Tile minimum and maximum sizes per widget type
- [ ] Pie and donut chart widget
- [ ] Copy and paste widgets between dashboards as JSON
- [ ] Area and scatter chart options
- [ ] A wizard control for a binding's own default, so a widget bound to a filter without a
      default can show data before a viewer sets it (decision 45)
- [ ] Let the host choose the dashboard's heading levels. `<Dashboard>` always renders its
      title as an `<h2>` and each tile title as an `<h3>`, so a dashboard placed under a page's
      own `<h2>` or `<h3>` section (or several dashboards on one page) breaks the page's heading
      outline for screen-reader users, and nothing can be passed to fix it.
- [ ] A saved dashboard can carry arbitrary extra data. Core's `loadDashboard` keeps top-level
      keys it doesn't know, so a save sent by hand with, say, a `constructor` or `notes` key is
      accepted, stored and handed back with the dashboard (as plain data, so it does nothing).
      Decide whether to strip unknown keys or reject them. Either changes what `loadDashboard`
      accepts or returns, so it must not become a breaking change without the owner's say
      (found while reviewing `examples/next`)
- [ ] Keep keyboard focus when a toolbar button goes away. A keyboard user who presses Edit
      (or Save or Cancel) with Enter finds focus back on the page's `<body>`, because the button
      they pressed is replaced, so a screen reader loses its place in the dashboard. Found while
      writing the Forms and actions docs page.
- [x] A form tile's submit button ignores a click while a field message is showing. Type 50 in
      a number field limited to 20 and press Enter ("Must be at most 20" appears), correct it to
      2, then click the button: the field's blur removes the message, the button moves up 22px
      under the pointer, and the click never lands. The second click works. Reserve room for the
      message or keep the button still. Found by a docs reviewer following the Forms and actions
      page. The message now goes while typing, so the button is still by the time of the click.
      Left: a click while an invalid value shows no message yet is still lost to the blur that
      adds it (decision 193).
- [ ] Form tile follow-ups from the loose-ends review: a click on the submit button while an
      invalid value shows no message yet is still lost to the blur that adds it (decision 193);
      the wizard test "turns a context binding it does not offer into a checked value set here"
      passes without that fix and should first assert the kept option; and the same duplicate
      React key can happen in the wizard's `schemaIssues` list
- [ ] Make a table tile's sideways scroll reachable by keyboard. In a narrow tile (a 360px
      phone, say) the table widget's columns overflow and scroll sideways with touch or a mouse,
      but the scrolling box can't be focused, so a keyboard user can't reach the hidden columns.
- [ ] Keep keyboard focus on a tile's Refresh button. The button is `disabled` while its tile
      fetches again, so pressing it with Enter or Space drops focus to the page's `<body>`. Use
      `aria-disabled` and ignore the press instead, or put focus back when the fetch ends. Found
      while reviewing fetching data on the server; it predates that change.
- [ ] Two builds of the same commit can differ. `packages/widgets/dist/kpi.d.ts` and
      `kpi.d.cts` list one union's properties in a different order from one `pnpm build` to the
      next, so the packed tarball is not the same bytes each time. Find where tsup's
      declaration build gets its order and pin it. Found while reviewing the source map comment
      fix.
- [ ] Harden `scripts/dedupe-source-map-comment.mjs` against input the build doesn't produce
      today: walk back from the end of the file line by line instead of using one regex (which
      is slow on a file with thousands of comment-like lines and treats U+2028 as a line
      break), trim a comment's file name before comparing it, don't follow a symlinked folder
      out of `dist`, and treat two comments with a blank line between them as duplicates. Found
      in the same review; none of it changes today's built files.
- [ ] Keep a wide host input inside the Edit filters dialog. On a 360px phone, a number
      component from `inputComponents` whose `<input>` keeps its default width (a stepper with a
      button each side, say) pushes a new filter's Label, Type, Name and Default fields about
      30px past the card's border. tileloom's own number input fits. The dialog's fields could
      clamp what they hold (`min-width: 0` on the grid items). Found by a docs reviewer following
      the filter bar section of the Forms and actions page; the docs' stepper now sets
      `width: 0` to avoid it.
- [ ] Check a text field's length as the viewer leaves it, in plain words. A form field from
      `z.string().max(30)` says nothing on blur, unlike a number's `.max(20)` ("Must be at most
      20"); on submit it shows Zod's own "Too big: expected string to have <=30 characters".
      `.min()` on a string is the same. Found by a docs reviewer following the Forms and actions
      page; the docs' Note field no longer sets a length.

- [ ] Make the default focus ring easier to see on a light page. With no theme tokens set, the
      ring on the Edit button, a tile's move handle and the filter inputs is the text colour at
      45% (`--color-ring` in `styles.css`), which on a white card with near-black text measures
      about 2.9:1, under the 3:1 WCAG asks of a focus indicator. Found by a reviewer tabbing
      through the demo on the Frameworks docs page; in dark mode it measured about 4.4:1. The
      form tile's submit button is worse: the ring sits on the dark button with no offset, so a
      reviewer on the Forms and actions page saw no ring in light or dark mode
- [ ] Clear the form tile's "Fix 1 field to continue." once the fields are fixed. After a failed
      submit, correcting the field removes its message as you type, but the status line under
      the form keeps saying "Fix 1 field to continue." until the next submit, so a screen reader
      user hears stale advice. Found by a docs reviewer following the Forms and actions page
- [ ] A number field that only takes whole numbers (an `int()` schema) opens a decimal keypad
      on phones, because the form tile's and filter bar's number inputs always use
      `inputmode="decimal"`. Use `numeric` when the field can't take a fraction. Found by a docs
      reviewer on the Forms and actions page
- [ ] When a table tile scrolls sideways (at 360px, on the Forms and actions demos), its scroll
      box can't be reached with the keyboard, so a keyboard user can't see the cut-off columns.
      Found by a docs reviewer
- [ ] A line chart's date axis that crosses into a new month shows only day numbers ("Oct 8 15
      22 29 5 15"), so the reader can't tell where November starts. Found by a docs reviewer on
      the Filters and variables demo
- [ ] Fit a KPI card into its minimum 2×2 tile. A card with a label and a change line that
      wraps (revenue with `previous`, two columns wide) is 82px tall in a tile body 66px high,
      so the tile scrolls and the comparison is cut off at the bottom. It happens in a
      left-to-right page as well, on main too. Two columns are also too narrow for a long value:
      `٦١٬٩٣٠٫٠٠ US$` in `ar-EG` is 217px wide in a 193px tile body. The card could drop its
      label, or shrink its value, when the tile is that small. Found in review of the
      right-to-left KPI fix (decision 195), whose Storybook story uses 2×3 tiles for now
- [ ] Loose ends from the review of view mode without react-grid-layout (decision 197): the
      toolbar's Try again button for the edit grid stays enabled while the dashboard saves,
      unlike every other toolbar button; `EditGrid.tsx` reads `document.activeElement` without
      a null check; the README's "What your app downloads" section still says CSS places the
      tiles only until the dashboard has measured itself; and decision 197 says `Dashboard.tsx`
      imports `verticalCompactor`, which `grid-cells.ts` does
- [ ] In a form tile, a `z.email()` or `z.url()` field with a bad value shows no message when
      you leave it, only when you submit, while a missing required value or a number out of range
      shows one as soon as you leave the field. Check the format on blur too. After a submit,
      the format message also goes at the next keystroke in any field while the value is still
      wrong, and "Fix 1 field to continue." stays though no field shows a message. Found by docs
      reviewers on the Forms and actions page

## Later

- Waiting on the owner: parts of the Edit filters design that didn't fit its 4.5 kB chunk
  (decision 86). Move up and Move down on each card, help text under Name, how many widgets
  read a filter in the "Removed" message, a visible hint at 50 filters, and the two date
  inputs of a default as one labelled group. Together they take the chunk to about 4.9 kB,
  so the owner chooses between a larger budget and leaving them out
- Widgets that set variables: click a chart bar or select a table row to filter other widgets
- Select options loaded from a data source, multi-select and dependent variables
- Action buttons, row actions in tables, editing an existing record, inline-editable tables
- Optimistic updates for actions
- Adapters for other frameworks, built on `@tileloom/core`
- Export a dashboard as an image or PDF
