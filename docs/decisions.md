# Design decisions

Agreed before 0.1.0. When one of these changes, edit the entry and say why.

## Naming and license

1. Packages are `@tileloom/core`, `@tileloom/react` and `@tileloom/widgets`. Create the
   `tileloom` npm org before the first publish.
2. MIT license, `Copyright (c) 2026 tileloom contributors`.
3. The three packages are versioned together (Changesets `fixed` group), so consumers never
   have to work out which versions are compatible.
   Releases are cut on `main` without a "Version packages" pull request: `pnpm version-packages`
   bumps the versions and writes each package's `CHANGELOG.md`, that commit is pushed to `main`
   with the changes it releases, and the release workflow then creates a GitHub Release tagged
   `vX.Y.Z` with the notes from `scripts/release-notes.mjs`. It publishes to npm once that is
   turned on. Changelogs use Changesets' built-in format, which links each entry to its commit;
   `@changesets/changelog-github` needs GitHub's GraphQL API, which the environment that cuts
   releases can't reach.

## Scope

4. `core` has no framework dependencies. Only the React adapter ships in 0.1.0; other adapters
   can be built on `core` later.
5. React `^18.2 || ^19`.

## Integration

6. Setup should take one install, one CSS import, a data source registration and a
   `<Dashboard>`. `@tileloom/react` re-exports `@tileloom/core`, so most apps install one package.
7. Only `react` and `react-dom` are peer dependencies. react-grid-layout, TanStack, zod, Radix
   and ECharts are regular dependencies. This replaces the original rule that
   react-grid-layout be a peer.

## Dependencies and size

8. Every devDependency and the playground's dependencies are pinned to exact versions, and
   `pnpm-lock.yaml` is committed. `.npmrc` sets `save-exact=true`.
9. Runtime dependencies of the published packages use `^` ranges with a current minimum. An
   exact pin would make npm install a second copy whenever the host app is on a different patch
   version, and both copies would end up in the host's bundle.
10. Dependabot opens weekly update PRs for npm packages and GitHub Actions. Actions are pinned to
    commit SHAs.
11. Node: we develop on 26 (Active LTS) and CI tests 22, 24 and 26, the lines that still get
    security fixes. `engines` requires 22 or newer. `@types/node` stays on 22 so code can't
    accidentally use an API the oldest supported line lacks. Drop a line from CI when it reaches
    end of life.
12. TypeScript is held at 6.x. tsup builds type declarations through the TypeScript compiler API,
    which TypeScript 7 doesn't ship. This affects our build only, not consumers.
13. Bundle size is checked in CI with size-limit. Budgets (brotli) are in `.size-limit.mjs` (a
    `.mjs` file since decision 168). Dependencies are not bundled into our output, so the host's
    bundler can dedupe them.

- The workspace pins `@types/node` to the oldest supported Node line through a pnpm override.
  Without it, packages that don't list it get the newest version as a peer, which installed a
  second copy of Vitest and broke the jest-dom matcher types.

14. Code that only edit mode needs (the wizard, TanStack Form, drag handles) is lazy-loaded, so a
    view-only dashboard doesn't download it. Each built-in widget gets its own entry point
    (`@tileloom/widgets/line` etc.), so an app that only uses the KPI card never loads ECharts.

- The add-widget wizard (with TanStack Form and `@tileloom/core/forms`) is a separate chunk,
  loaded with `React.lazy` when edit mode starts, so it's usually ready by the time someone
  presses Add widget. Drag handles stay in the main bundle: they're small and use
  react-grid-layout, which view mode needs anyway. The maths behind moving and resizing a tile
  with the keyboard moved into the wizard chunk with decision 100, to pay for server rendering
  within the 14 kB budget. Once the chunk is there a key press applies at once, as it did
  before. Keys pressed earlier wait and then apply in order, one cell each; they are dropped if
  editing ends first, and do nothing if the chunk can't be downloaded. Only the ESM build is
  split; the
  CommonJS build (for Node and older tools) stays one file, because tsup's CommonJS splitting
  is experimental. size-limit tracks the initial load and the wizard chunk separately.
- `@tileloom/widgets` exports its light widgets (KPI, and later the table and list) from the
  package root and from their own entry points. Charts are entry points only, so importing the
  root never pulls in ECharts.
- Built-in widgets have no `labels` prop of their own. Each is made by a factory such as
  `createKpiWidget({ labels, locale })`, and the default export (`kpi`) is the English copy.
- The widgets use the same Tailwind classes and theme as `@tileloom/react`, and react's
  stylesheet scans the widgets source, so an app imports one stylesheet.
- The KPI card shows an unfavourable change in `destructive` and a favourable one in the normal
  text color, with an arrow and screen-reader text either way. tileloom doesn't add a "success"
  color: presets would need one, and shadcn has none.
- Charts read their colors from five tokens, `--tl-chart-1` to `--tl-chart-5` (the shadcn
  presets map them to `--chart-1` to `--chart-5`). With none set, the first line takes the text
  color and the rest use Okabe and Ito's color-blind-safe hues. The colors are resolved to rgb()
  on the chart's element and read again when `<html>` or `<body>` changes class, `data-theme`
  or style, so a dark-mode switch recolors the charts.
- Charts render with ECharts' SVG renderer, and the tooltip uses its rich-text mode, so series
  names from a data source are drawn as text and never parsed as HTML. The chart itself is
  hidden from screen readers, which get the same numbers as a table (the first 50 rows).
- The bar chart puts every x value on a category axis, dates included, so each bar gets the same
  width and its own label. Its value axis always starts at zero, since a bar's length is what
  readers compare. The line chart keeps time and number axes, and fits its axis to the data
  unless asked to start at zero.
- The table renders every row up to 100 rows and only the rows in view beyond that, with
  spacer rows above and below so the native table layout keeps its column widths. Virtualized
  tables set `aria-rowcount` and `aria-rowindex` so screen readers know where they are. Sort
  buttons are named by their column and the header carries `aria-sort`, as in the WAI-ARIA
  sortable table pattern. Missing values sort last in both directions.
- The list picks its columns by type unless the options name them. A named key that isn't in the
  result leaves that part empty instead of falling back, so a renamed column shows up as a gap
  rather than as the wrong data. Items have a fixed height, which keeps virtual scrolling exact.
- Edit mode keeps an undo history of up to 100 changes, cleared when editing ends. Ctrl+Z (⌘Z)
  undoes and Ctrl+Shift+Z or Ctrl+Y redoes. The shortcut is heard on the document, because
  removing a tile leaves focus on `<body>`, but only acts when focus is in the dashboard or on
  `<body>`, and never in a text field or the wizard, so the host page's own undo still works.
  `onChange` is called with the result of each undo and redo.
- `@tileloom/react` re-exports core, but its `Dashboard` name is the component, so the saved
  JSON type is exported from react as `DashboardJson`. Core still calls it `Dashboard`.
- What only the editor needs from core lives at `@tileloom/core/forms`. `describeFields` turns
  an `optionsSchema` or `paramsSchema` into flat fields: text, number (with bounds), checkbox
  and select (enums and literal unions). Titles and descriptions come from the schema's
  metadata. Arrays, nested objects and other shapes aren't editable in a form: they keep their
  default, and a widget type that needs one set has to be configured in code.

## Data contract

- Registries are built once from arrays and throw on empty or duplicate ids. A silent
  "last one wins" would make a dashboard depend on registration order.
- A widget type's options are validated by `optionsSchema` (the original plan called it
  `configSchema`), matching the `options` field of saved widgets.
- An input slot is required and takes one query unless it says `required: false` or `max: n`.

`core`'s own schemas use `zod/mini`, Zod's tree-shakable build. Public APIs that take a schema
from the consumer (params, widget options, context) type it against `zod/v4/core`, so both Zod
and Zod Mini schemas work, as Zod's guide for library authors recommends. With Zod Mini bundled, core is budgeted at 12 kB (minified and brotlied); most apps already ship Zod, so the real cost is lower.

Core's schemas don't call `z.minLength()`, `z.gte()` or `z.int()`. Each pulls a class into the
bundle (`z.int()` also brings a table of number formats), about 600 bytes together, and dashboard
variables needed that room to fit the 12 kB budget. `packages/core/src/checks.ts` has `nonEmpty`
and `atLeast` instead, written with `z.check()`. They accept and reject the same values and
report the same kind of issue at the same path, and `checks.test.ts` compares them with zod's
own. For the same reason a variable's name pattern, counts and defaults are checked by hand in
`validateDashboard`, not with `z.regex()`, `z.maxLength()` or `z.refine()`. After variables,
core is about 30 bytes under the budget, so the next core feature needs either more savings of
this kind or a decision to raise it.

15. Result shapes (see `packages/core/src/results.ts`):
    - `scalar = { value: number | string | null, label?, unit?, previous? }`. A widget derives
      the change and percent change from `previous`, so a data source can't send a delta that
      disagrees with its own numbers. (This replaces the earlier `delta` field.)
    - `table = { columns: [{ key, label?, type: 'string' | 'number' | 'date' | 'boolean' }], rows }`
    - `series = { x: { type: 'number' | 'date' | 'string', label? }, series: [{ key, label?, points: [x, y | null][] }] }`
    - Dates can be `Date` objects, ISO strings or epoch milliseconds.
    - Data sources return the bare result; tileloom tags it with the declared shape before a
      widget sees it, so data sources don't repeat themselves.
    - `validateResult` checks structure, cell and x-axis types, and unique keys. It walks every
      row, so the React layer runs it in development builds only.
16. A widget can read from several data sources. Widget types declare named input slots, for
    example `inputs: { primary: { shapes: ['series'], required: true }, compare: { shapes: ['series'], max: 3 } }`.
    A saved widget stores `queries: [{ slot, dataSourceId, params }]`, and the wizard asks for a
    data source per slot.
    Changing a widget reopens the same wizard, filled in from it, and keeps the widget's id and
    place in the layout. While the type stays the same, whatever the wizard can't show is kept as
    saved: a second query for a slot, options it has no input for, a binding's default. Picking
    another type starts the data and settings over and keeps only the title.
17. If saved JSON references a widget type or data source that isn't registered, the tile shows
    a placeholder and its JSON is kept as is, so saving doesn't delete it.

## Saved dashboards

- The dashboard JSON keeps fields tileloom doesn't know, at the top level and on widgets, so an
  app can store its own metadata and an older tileloom version doesn't drop a newer field.
- `validateDashboard` separates errors from warnings. Errors (bad structure, duplicate widget
  or layout ids) mean the JSON can't be rendered. Everything that only affects one tile, like an
  unknown widget type or data source, a slot mismatch or options that fail their schema, is a
  warning, so one broken tile never blanks a dashboard.
- `refreshInterval` is in seconds with a minimum of 5, to keep a typo from hammering a backend.
  It can be set on a widget and at the top level of the dashboard. The dashboard's value is the
  default for widgets without one, and a widget's own value always wins. The top-level field is
  optional and was added without a version bump: older dashboards load unchanged, and an older
  tileloom keeps the field as an unknown one.
  There is no maximum in the schema, but the refresh timer is capped at 2,147,483,647 ms (about
  24.8 days), the longest delay a browser timer takes. A longer one would overflow and refetch
  in a loop.
- `migrateDashboard` runs migrations one version at a time on a copy and refuses a dashboard
  newer than the running tileloom. `loadDashboard` migrates and validates in one call and
  reports a version problem as an error instead of throwing.
- `executeQuery` is the one place a query runs. It resolves bindings, validates params with the
  source's schema (so schema defaults apply), checks the abort signal, and tags the result with
  its shape. It throws `MissingContextError`, `MissingVariableError`, `InvalidParamsError` or
  `InvalidResultError` for problems tileloom can name and lets a data source's own errors
  through unchanged.

## Context bindings

- `$ctx` can be a key or a dot path (`customer.id`). An exact key wins over a path, and lookups
  only follow an object's own properties, never its prototype.
- Bindings are recognized at the top level of a widget's params. A binding nested inside an
  object or array param is kept as a literal.
- `null` in the context is a value; `undefined` or an absent key is missing, and the widget
  reports every missing path at once.

18. A param is either a literal or `{ "$ctx": "customerId", "default"?: ... }`. There are no string
    templates or expressions.
19. `<Dashboard contextSchema={zodSchema}>` declares which keys can be bound. The wizard offers
    "bind to context" for a param when a key of a matching type exists.

- Matching (`bindableKeys` in `@tileloom/core/forms`): a text param takes text keys and
  selects of strings, a select takes selects whose choices it all allows, and numbers and
  checkboxes take keys of their own kind. Only top-level keys of `contextSchema` are offered.
  A bound param is saved as `{ "$ctx": key }` and skipped by the wizard's checks, since its
  value only exists at runtime; the query reports a missing or invalid value instead. The
  wizard's wording says "the page" rather than "context", because the people adding widgets
  aren't the developers who wrote the schema.

20. Dashboard-level filters are built on dashboard variables (decisions 32 to 36). An earlier
    plan resolved them from the same scope as host context; decision 32 replaced that.

## Layout

21. Users edit the `lg` layout. Smaller breakpoints are derived from it until someone edits at
    that size; the edited layout is then stored as an override.

- Grid columns follow react-grid-layout's defaults (12, 10, 6, 4, 2). A derived layout scales
  widths down but keeps every tile at least 2 columns wide; plain proportional scaling made
  one-column tiles on phones. Tiles are placed in reading order, each at or below the row of
  the one before. On grids of 6 or more columns a tile first tries its scaled `lg` column, so
  `md` and `sm` look like `lg`; on narrower grids tiles flow into the first free spot, which
  reads like a stacked mobile view. Derived layouts never overlap. Adding a widget puts it in
  the first free spot of every stored breakpoint; derived breakpoints pick it up from `lg`.
- On grids of 6 or more columns a derived tile's two edges are scaled and rounded, and its
  width is the gap between them. Rounding each width down left the last `md` column empty:
  4 + 8 of 12 columns became 3 + 6 of 10, short of the toolbar's right edge, which is what a
  dashboard 997 to 1200px wide (the Vite starter's `#root` is 1126px) showed with no host CSS.
  Grids under 6 columns still round widths down, so phone layouts didn't change. Stored
  overrides are left as they are.

## Runtime

22. Edit mode has Save and Cancel. Save calls `onSave(dashboard)`. `onChange(draft)` is optional
    and fires on every edit, for apps that autosave. Cancel restores the last saved state.
23. `mode` (`'view' | 'edit'`) is a controlled prop with `onModeChange`. The default toolbar has
    an Edit button; `canEdit={false}` hides it and a slot replaces it.
24. Pass `queryClient` to share a TanStack Query cache with the host. Without it, the dashboard
    creates its own client. It never picks up the host's provider implicitly.

- Edit mode keeps its draft in a TanStack Store. The draft is empty until the first change, so
  entering edit mode copies nothing and Cancel just drops it. Tiles keep showing live data
  while being edited.
- Tiles are dragged by a handle button in their header, not by the whole tile, so charts and
  tables inside a tile still get clicks and scrolling. The handle is a real button: with it
  focused, the arrow keys move the tile one cell and Shift+arrow resizes it. Moving down skips
  past the tile below, the way a drag does, because with upward compaction a one-row move would
  float straight back. Each change is announced through a polite live region
  (`labels.widgetMoved`, `labels.widgetResized`), with columns and rows counted from 1, and the
  handle's description (`labels.keyboardHint`) explains the keys.
- Moving or resizing at the `lg` size changes the main layout; doing it at a smaller size stores
  an override for that size (decision 21). Only drops and resize ends count as edits, so the
  grid settling on first render never marks the dashboard as changed.
- The add-widget wizard is a native `<dialog>` opened with `showModal()`, so the browser traps
  focus, closes it on Escape and makes the page inert; no dialog library is needed. It has three
  steps: widget type, a data source per input slot (with that source's params), then title and
  options. Required slots start on the first matching data source and optional ones on None.
  Forms come from `describeFields`, run on TanStack Form, and check required fields and number
  bounds as you go; on Add the values are also parsed with the real schemas, so rules the form
  can't express (a regex, a refinement) still show their message. A new widget goes into the
  first free spot at its type's `defaultSize`, focus moves to its move handle so it can be
  placed with the arrow keys, and the addition is announced.
- The toolbar's Dashboard settings button opens a second `<dialog>` for the dashboard's title
  and refresh interval. It shares the wizard's dialog shell and lazy chunk. Saving it is one
  undo step, fires `onChange` once and reaches the host through the toolbar's Save like any
  other edit, so there are no new props. Saving with nothing changed is treated as a cancel.
  The interval is a list of presets from 10 seconds to an hour, not a number field: nothing
  typed there can be invalid, and nobody picks one second by accident. An interval set in code
  that isn't a preset shows as its own option and is kept. A cleared title or "Off" removes the
  key from the JSON. The new interval applies to the tiles as soon as the dialog is saved,
  before the dashboard is.
- react-grid-layout's stylesheet is folded into tileloom's, scoped to `.tl-root`, so apps import
  one stylesheet. The drop placeholder is a dashed outline in the inherited text color.
- A widget's component renders only once all of its queries have loaded. tileloom's tile shows
  loading, waiting-for-context and error states, so widget authors write the success case only.
  The component gets `data` by slot, its `options` parsed by `optionsSchema` (defaults applied)
  and `isRefreshing` for background refreshes, during which the old data stays on screen.
- Queries are cached under `['tileloom', dataSourceId, resolvedParams]`. Two widgets asking for
  the same thing share one request, and a context change only refetches the queries whose
  params depend on it. A data source that reads `context` directly instead of binding a param
  won't refetch when that value changes, so binding is the documented way.
- The tile shows "No data" when a widget has results and all of them are empty (`isEmptyResult`:
  a `null` scalar, a table without rows, series without a non-null point). Zero and empty
  strings are values, not empty.
- A failed query shows the error's message as plain text, with Try again. Failed queries use
  TanStack Query's retry defaults (three retries with backoff), so a brief network blip doesn't
  show an error; apps that want errors sooner pass their own `queryClient`.
- Results are checked against their declared shape in development builds only (where the
  bundler sets `process.env.NODE_ENV`). Without a bundler the check is off.
- The dashboard runs `loadDashboard`, so saved JSON from an older version renders after
  migrating. A dashboard with errors shows the list of problems instead of a blank area.

## TanStack

25. TanStack libraries used and what for:
    - Query: widget data fetching.
    - Table: the table widget.
    - Form: the wizard's generated config and param forms (zod through Standard Schema).
    - Virtual: long tables and lists.
    - Store: editor state (the draft dashboard and its undo history), and in a store of its own
      the filter values a viewer has set.
    - Pacer was planned for debouncing and then dropped: charts redraw from a ResizeObserver,
      which already fires at most once per frame, and debouncing `onChange` is the host's call
      (it gets every draft and can debounce its own autosave).
    - Router: the playground only. A library shouldn't take over the host's routing.

## UI

26. Keyboard users can do everything: the wizard and tile controls work with the keyboard and
    screen readers, arrow keys move the focused tile and Shift+arrow resizes it, and changes are
    announced through a live region.
27. All user-facing strings come from one `labels` prop with English defaults. No i18n library.
28. Components come from shadcn, styled with Tailwind v4 using the `tl:` class prefix, and
    ship as a compiled `@tileloom/react/styles.css` without Tailwind's preflight. Host apps
    don't need Tailwind, and nothing outside the dashboard is touched.
29. tileloom has no theme of its own and never forces one. With nothing configured it
    inherits the page's text color and font, mixes neutral tints (borders, muted text, hover)
    from the inherited text color, and uses the system colors `Canvas`/`CanvasText` for surfaces
    that must be opaque, which follow the page's `color-scheme`. There are no built-in light or
    dark palettes; `tl:dark:` follows the host's own `.dark` class or `data-theme="dark"`.
    Each token resolves as: `--tl-<name>` set by the app on the dashboard or any ancestor, then
    `--tl-preset-<name>` from an opt-in preset, then the page-derived fallback. tileloom never
    declares `--tl-*` itself, so the app's value always wins.
    Presets: `themes/shadcn.css` (Tailwind v4 tokens) and `themes/shadcn-v3.css` (HSL channels).
    They're opt-in because mapping `--primary` automatically would break pages that define it in
    a different format.
    Text alignment is the exception to inheriting: `.tl-root` sets `text-align: start` in the
    `base` layer at zero specificity. A page that centers its text, as the Vite starter's `#root`
    does, otherwise centered tile titles, numbers and the wizard. It is set on the root only, so
    `tl:text-center` inside still centers, `start` follows `dir="rtl"`, and a host can override
    it with `.tl-root { text-align: … }`. Unlayered host rules on elements (`h2 {}`) would win
    over tileloom's layered styles. Decision 194 handles this.
30. Charts use ECharts, importing `echarts/core` and only the chart types each widget needs.
    Since decision 196 each chart downloads these parts with `import()` when the first chart of
    its type draws.

## Docs

31. The README has the quickstart. Storybook MDX pages cover the API and guides. Storybook and
    the playground are deployed to GitHub Pages.

## Shared state between widgets

Decided on 2026-12-10. Widgets can't talk to each other today; these decisions add the smallest
thing that lets one input change what several widgets show.

32. tileloom owns shared state as dashboard variables. A dashboard declares its variables (name,
    type, label, default) in its JSON. Viewer-set values are read with a new binding,
    `{ "$var": "dateRange" }`, and host values keep `{ "$ctx": "storeId" }`. The two namespaces
    never mix, so a viewer can't shadow a tenant or customer id the host put in `context`, and
    the JSON shows which inputs a viewer controls. A missing variable behaves like missing
    context: the tile says what it's waiting for.
33. The new binding changes what saved JSON means, so the schema goes to version 2 with a
    migration from 1 that changes nothing. A release that only knows version 1 refuses a
    version 2 dashboard instead of reading `$var` as a literal.
34. In the first version only a filter bar above the grid sets variables. It is generated from
    the declared variables and edited in edit mode. Widgets setting variables (a clicked bar, a
    selected row) come later, behind an API where a widget type declares what it may set.
35. Current values live in the dashboard's store and reset on reload. `initialVariables` and
    `onVariablesChange` let a host mirror them to the URL or storage. tileloom doesn't touch the
    URL itself. Text input is debounced; other controls apply at once.
36. Variable types at first: text, number, select with a fixed option list, and date range.
    Options loaded from a data source, multi-select and variables that depend on each other are
    deferred; they are where this feature gets complicated in other tools.

## Widgets that change data

Decided on 2026-12-10.

37. Hosts register actions next to data sources: `{ id, name, inputSchema, run(input, context) }`.
    `run` is host code that calls the host's API, so tileloom still never writes anything
    itself. Dashboard JSON names an action by id. An unregistered action renders the same
    placeholder as an unknown data source.
38. The first write widget is a form tile. Its form is generated from the action's `inputSchema`
    with TanStack Form and the wizard's field renderer. It creates records only. An input can be
    bound to `$ctx` or `$var`, in which case it is filled in and the viewer can't edit it.
    Editing an existing record, action buttons, row actions and inline table editing come later.
39. An action lists the data source ids it affects (`invalidates`). After a successful run,
    tileloom refetches only the widgets that read those sources. No optimistic updates yet.
40. Guardrails: the wizard offers whatever actions the host registered, so a host controls
    access by what it registers for each user, and `run` must still check permission on the
    server. An action marked `confirm` asks before running. Actions never run in edit mode.
41. Input is validated against the schema before `run`. `run` can throw an `ActionError` with a
    message and per-field messages, which the form shows beside the inputs and announces. Any
    other error shows a generic message with a retry. Error text is rendered as text, never HTML.
42. Hosts can pass a map of their own input components, by field type or named format, to
    generated forms (the wizard's and the form tile's). There is no render function for a whole
    form: tileloom keeps responsibility for labels, errors and keyboard behavior.

## Dashboard variables in core

Decided on 2026-12-10, while building decisions 32, 33 and 36.

43. A date range is `{ "from": "YYYY-MM-DD", "to": "YYYY-MM-DD" }`: calendar dates with no time
    or zone, both ends included. The data source decides what a day means in its time zone.
    Validation wants real dates (`2026-02-30` is refused) and `from` on or before `to`.
44. `$var` takes a variable name, or `name.from` / `name.to` for one end of a date range.
    Bindings only work at the top level of params and most data sources take flat `from` and
    `to` params, so without the parts a date range couldn't feed them.
45. A `$var` binding can carry its own `default`, used when the variable has no value. A
    `default` of `null` is how an author says "no filter when nothing is picked".
46. A text variable without a default starts as `''`, because an empty search box is a value.
    Number, select and date range variables without a default have no value, and a tile bound
    to one waits, naming the variable by its label.
47. A bad declaration (name, default, options, more than 50 variables) is an error and the
    dashboard doesn't load. A `$var` that names an undeclared variable, or a part the variable
    doesn't have, is a warning: it affects one tile, and at run time the tile waits. Resolving
    never looks at the declarations, only at the values it is given.
48. Variable names match `/^[A-Za-z][A-Za-z0-9_]{0,63}$/`. No dots, so a name can't be confused
    with a part, and `__proto__` can't be a name. Values are only ever read with own-property
    lookups, and `variableDefaults` builds its result with `Object.fromEntries`, so a variable
    called `constructor` is an ordinary key.
49. The migration from version 1 changes nothing, as decision 33 says, and that has two edge
    cases. A version 1 param that was exactly `{ "$var": "name" }` (with or without `default`)
    was a literal object and is now a binding to a variable that doesn't exist: the dashboard
    loads with a warning and the tile waits or uses the default. And a version 1 dashboard on
    which the host stored its own top-level `variables` field now has that field checked, and
    fails to load if it doesn't fit, as happened to `refreshInterval` when it was added. Both
    are unlikely, and there is no escape syntax for a literal `{ "$var": ... }` object.
50. `Dashboard.version` is typed `1 | 2`. Everything tileloom returns is version 2, but host
    code that writes `version: 1` in a literal keeps compiling, and the dashboard is upgraded
    when it's loaded. `validateDashboard` checks the current version only and tells the caller
    of an older one to use `loadDashboard`.
51. `resolveParams` gained a third argument for variable values and its failure result gained
    `missingVariables` next to `missing`, which still means context paths only. `executeQuery`
    throws `MissingContextError` when context is missing and `MissingVariableError` only when
    variables alone are. Data sources don't get the variables on `QueryContext`; they read them
    through bound params.
52. The wizard can't bind to variables yet, so when editing a widget it leaves a param bound to
    one out of the form and writes it back unchanged (decision 16: what the wizard can't show is
    kept). This decision also said that `<Dashboard>` gives every variable its default until the
    filter bar exists; decisions 53 to 60 replace that part. Decisions 61 to 63 replace the
    rest: the wizard now shows such a param and can bind one.

## The filter bar

Decided on 2026-12-10, while building decisions 34 and 35.

53. Everything typed is debounced, not only text. Decision 35 says "Text input is debounced;
    other controls apply at once", and we read "text input" as "anything typed": a number or a
    date typed digit by digit would otherwise run a query per keystroke, and Chrome reports
    years such as `0002` on the way to `2026`. Text, number and date fields apply 400 ms after
    the last keystroke, at once on Enter or blur, and never in the middle of an IME composition.
    Only a select applies at once. The debounce is a `setTimeout`; Pacer stays out (decision 25).
54. A tile keeps its previous data while a changed filter or context value loads, with the
    refresh button spinning, instead of going back to "Loading". Without this every filter
    change blanks every bound tile. `useWidgetData` remembers the last data of each query
    itself, by position, slot and data source: TanStack Query's `keepPreviousData` does nothing
    under `useQueries`, which starts a new observer when a query's key changes. First loads
    still say "Loading", a failed query still shows its error, and a tile whose variable lost
    its value still waits.
55. A variable with a declared default always has a value. Its number or date field can't be
    left empty ("Required") and its select has no empty option. A variable without a default
    can be emptied, which removes its value: bound tiles wait or use their binding's `default`
    (decision 45). Text always has a value, and empty text is `''` (decision 46). An optional
    filter that also starts with a value would need a "cleared" marker in what
    `onVariablesChange` reports, so authors who want "no filter" declare no default.
56. Filter values are uncontrolled. tileloom owns them in a TanStack Store of their own, apart
    from the editor's store, so Save and Cancel don't clear them. `initialVariables` is read
    once on mount; a host that wants other values remounts with a `key`. There is no controlled
    `variables` prop, setter or hook. What is shown and queried is derived on every render from
    the current declarations and what was set, so when the `dashboard` prop changes, a value
    that still fits is kept and one that doesn't falls back to its default.
57. `initialVariables` is untrusted: it usually comes from a URL. Each entry is checked with
    core's `isVariableValue`, the same rule a `default` must pass, and nothing is converted
    (`"5"` isn't a number). An unknown name or a value that doesn't fit is ignored without an
    error or a console message, because an old link is normal. Entries are read by own key
    only, never reach a query unchecked, and a date range is copied down to its two ends.
58. `onVariablesChange` reports what a viewer did, nothing else. It fires once per applied
    change or effective reset, from the event or timer and not from an effect, so StrictMode
    doesn't double it. It doesn't fire on mount, for `initialVariables`, when the `dashboard`
    prop changes, or after unmount, so a host that writes the URL can't loop. Its argument is a
    new plain object in declaration order holding every variable that has a value, defaults
    included, and passing it back as `initialVariables` reproduces the same filters. Filter
    values are never written into the dashboard JSON.
59. The bar is internal to `<Dashboard>` and made of native inputs, selects and date inputs, so
    it inherits the host's styles and locale and needs no new dependency. It is a
    `role="group"`, not a `<form>` (the host may already wrap the dashboard in one) and not a
    landmark. Its fields have no `name`, and Enter applies the filter and doesn't submit a host
    form. It stays usable in edit mode, where a filter change is not an edit. Reset filters
    goes back to the declared defaults, not to `initialVariables`, and uses `aria-disabled` so
    it keeps focus. Layout follows the dashboard's own width, not the viewport's.
60. Filter changes, resets and errors are announced through the dashboard's one polite live
    region, which now also speaks in view mode. Each filter message goes into a new node, so
    the same message twice in a row ("Region filter applied") is spoken twice, and the region
    is cleared when editing stops, so an old edit message isn't repeated.

## Binding params to variables in the wizard

Decided on 2026-12-10, while building the wizard half of "declare and edit variables in edit
mode, and bind params to them".

61. The wizard's "Where … comes from" picker lists the dashboard's variables after the context
    keys, and calls them filters, the word viewers already see on the bar. Matching is
    `bindableVariables` in `@tileloom/core/forms`: a text param takes text and select variables
    and either end of a date range (`period.from`, `period.to`), a number param takes number
    variables, a select param takes select variables whose options it all accepts, and a
    checkbox takes none. An object param can't be bound to a whole date range here, because the
    wizard has no field for object params; a binding like that made in code is written back as
    it was.
62. A binding the author leaves alone is saved exactly as it was loaded, its `default` included.
    Pointing the param at another variable writes a new `{ "$var": ref }` without a default.
    The wizard has no control for a binding's own default yet, so a param bound here to a
    number, select or date range variable that declares no default makes its tile wait until a
    viewer sets the filter. The wizard says so under the picker. A control for the default is
    on the roadmap.
63. A saved binding to a variable that is gone, or that no longer fits the param, gets one extra
    option, `"ref" (not available)`, with a sentence under the picker. It doesn't block Next or
    Save and is written back untouched until the author picks something else (decision 16).
    Inside the form, a binding is held as `ctx:key` or `var:ref`, so a context key and a
    variable of the same name can't be mistaken for each other.
64. The dialog for declaring and editing variables is designed but not in this release. Built
    to that design and placed in the wizard's lazy chunk, it took the chunk to 10.13 kB, over
    the 8 kB budget. The chunk was 5.81 kB before this release and is 6.19 kB with the binding
    picker alone. The choice between a larger budget, a chunk of its own and a smaller design
    is the owner's.
    For the same reason nothing was added to core's main entry, which sits at 11.99 kB of
    12 kB: `bindableVariables` lives in `@tileloom/core/forms` and imports only types from the
    rest of core.

## Actions in core

Decided on 2026-12-10, while building the actions registry (decisions 37, 39, 40 and 41).

65. Actions live at a new entry point, `@tileloom/core/actions`, and are not exported from
    `@tileloom/core`. The main entry with Zod Mini was 11,986 B of its 12,000 B budget, and the
    actions code is 974 B, so it could not go there. The entry has its own 1.5 kB budget.
    Core is now built with tsup's `splitting: false`. With splitting on, the registry code
    that `actions.ts` shares with the main entry moved into a chunk, and that alone took the
    main entry to exactly 12,000 B. With it off, `index.js` and `forms.js` are byte for byte
    what they were, and `actions.js` has its own copy of the registry. The cost is a second
    `DuplicateIdError` class: for an error thrown by `createActionRegistry`, check
    `error.name === 'DuplicateIdError'`, not `instanceof` with the class from `@tileloom/core`.
66. `runAction` resolves to an outcome and never rejects, unlike `executeQuery`, which throws.
    Every way an action can end is a state a form has to show: `success`, `invalid`,
    `rejected`, `error` or `aborted`. `resolveParams` and `validateResult` already return a
    union in the same way.
    `invalid` (the schema refused the input) and `rejected` (`run` threw an `ActionError`)
    share one shape, `formErrors` plus `fieldErrors` keyed by dot path, so a form shows both
    with the same code. A run that resolves after its signal aborted is still `success`,
    because the write happened and the caller has to refetch.
67. An action without an `inputSchema` gets `{}`, whatever input was passed. A data source
    without a `paramsSchema` gets its resolved params as they are. The difference is on
    purpose: nothing unvalidated reaches host code that writes.
68. An `ActionError` is matched by `error.name === 'ActionError'`, not `instanceof`. Core ships
    as ESM and CJS, and a host can end up throwing the class from one copy into `runAction`
    from the other. Its `fieldErrors` are read defensively, since they often come straight
    from a server response: own keys only, a string or a list of strings per key, anything
    else dropped.
69. `confirm` is `boolean | string`: `true` asks tileloom's default question and a string is
    the question. An object with a title or a button label can be added later without breaking
    this. `runAction` doesn't read `confirm`. Whoever calls it has already asked.
70. Core doesn't enforce "actions never run in edit mode" (decision 40). It has no notion of a
    mode, and a flag the caller passes proves nothing. Not calling `runAction` while editing
    is the React layer's job, in the form tile.
71. The actions registry changes nothing in dashboard JSON: no new field, no schema version,
    and `validateDashboard` is untouched. The form tile decides how a widget names its action
    and its bound inputs. `invalidates` ids are not checked against the data source registry,
    because the two registries are independent and an id nothing reads does nothing.
72. The owner settled decision 64: the "Edit filters" dialog gets a lazy chunk of its own,
    loaded when the dialog is opened, with its own size-limit entry of about 4.5 kB. The
    wizard chunk keeps its 8 kB budget, so someone who only adds widgets never downloads the
    dialog. The owner also confirmed `@tileloom/core/actions` as the home for actions
    (decision 65).
73. Three things the review of the actions registry noted are fixed in a patch release before
    the form tile depends on them: `ActionOutcome` narrows in an if/else chain, `runAction`
    resolves to `error` when called without options, and the success outcome carries a copy
    of `invalidates`. The split is source-compatible, since the old and new unions are
    assignable to each other, and a non-array `invalidates` on an action that skipped the
    registry gives `[]`, because throwing after `run` had written would invite a second write.
    Guides in Storybook use lists where a Markdown table would go, because this Storybook
    doesn't render tables in MDX and one table isn't worth a new dependency. The data sources
    and variables guides were converted the same way.

## The form tile

Decided on 2026-12-10, while building decision 38.

74. The form tile is `formWidget` in `@tileloom/react`, not a widget in `@tileloom/widgets`. It
    needs things only `<Dashboard>` has: the action registry, the mode, the live region, the
    query cache, the wizard's field renderer and the labels. Decision 42 will also give the
    wizard and the form tile one map of input components. `@tileloom/react` now re-exports
    `@tileloom/core/actions`, so an app that uses actions still installs one package
    (decision 6). Hosts pass actions as `<Dashboard actions>`, and the registry is built on
    mount like the data source registry, so a duplicate id or a missing `run` throws there.
    A host that never uses actions downloads at most 1 kB of `@tileloom/core/actions` for this.
75. A widget type may have no input slots. `createWidgetTypeRegistry` used to throw for one, and
    the form type reads no data. Each slot that is declared is still checked. A tile without
    queries has no refresh button, whatever its type.
76. A form tile saves `options.action` (the action's id) and `options.inputs`, a map of params
    like a query's. There is no new field on the widget and no schema version: a release that
    doesn't know the `form` type shows its unknown-widget placeholder and keeps the tile.
    `inputs` goes through `resolveParams`, so `$ctx` and `$var` stay apart as they do for
    queries, and a tile whose bound value is missing waits like a data tile does. Only keys of
    the action's schema are read from `inputs`. The bound values are added to the input last,
    so nothing a viewer typed can stand in for one. The wizard writes bindings only. A plain
    value written in code is a fixed value, and the wizard keeps it (decision 16).
    The wizard recognises the form type by its component, not its `type` id, so a host can
    spread `formWidget` and rename it.
77. The tile is a `role="group"` and not a `<form>`, for the reason in decision 59: the host
    may already wrap the dashboard in one. Its inputs have no `name`, Enter in an input submits
    the tile and nothing else, and the button is `type="button"`. Results are announced through
    the dashboard's live region (decision 60), so the tile has no `role="alert"` of its own and
    nothing is spoken twice.
78. `confirm` asks inline: the question, Cancel and Confirm take the place of the button row.
    A modal would pull the dialog code into every dashboard with a form, and an inline panel
    works at any tile size. Focus goes to the panel itself, not to a button, so a key held
    down from the submit can't confirm, and Cancel sits where the submit button was, so a
    double click lands on it. Try again after an unexpected error doesn't ask a second time.
79. Actions don't run in edit mode (decision 40), and this is where that is enforced. The form
    sits in a disabled `fieldset` as a preview, and the submit handler returns early as well.
    A run that was already in flight when editing started is not aborted, because the write may
    have happened. Its data sources are still refetched and its result is not shown. Only
    unmounting the tile aborts a run.
80. The tile is its own lazy chunk with its own 4 kB budget, as the actions entry got its own
    in decision 65. A dashboard without a form tile downloads neither it nor TanStack Form.
    It measures 3.13 kB. The wizard chunk is 6.29 kB of 8 kB with the action step.
    The "initial load" figure went from 11.23 kB to 13.81 kB of 14 kB, and part of that is an
    over-count. The entry sums `index.js` and every `chunk-*.js`, and the field renderer and
    its value helpers, which the wizard and the form tile share, now sit in one of those
    chunks (about 1.3 kB). A view-only dashboard without a form tile never requests that file.
    The budget and its glob were left alone. What is new in the initial load is the 21
    labels, the `actions` prop and the form type's definition.
81. A `$var` in `options.inputs` that names a variable the dashboard doesn't declare gets no
    warning when the dashboard loads, unlike one in a query's params (decision 47). The check
    lives in core's main entry, which has no room for it. At run time the tile waits and names
    the variable.

## The Edit filters dialog

Decided on 2026-12-10, while building decision 72.

82. The dialog is loaded by a plain `import()` in the button's click handler, not with
    `React.lazy`. A rejected `lazy` would throw into the host's error boundary, and here a
    failed download has to end as a message in the toolbar and a button that can be pressed
    again. Nothing is preloaded when edit mode starts. The dialog is mounted when it opens and
    unmounted when it closes, so each opening starts from the dashboard on screen, and it hands
    the dashboard one change to apply, which keeps the code that writes `variables` out of the
    initial load.
83. A filter that widgets read has its name and type fixed in the dialog. Renaming it there
    would mean rewriting `$var` bindings in widget params and form-tile inputs, which is more
    code than the chunk has room for and a wider change than a dialog about filters should
    make. A widget reads a filter when a top-level value of one of its queries' params, or of
    `options.inputs`, is a binding to it or to one end of it. Removing such a filter is
    allowed and leaves the bindings alone (decisions 16, 47 and 63 cover what the tiles and
    the wizard then show). A developer can still rename in the JSON.
84. The dialog's strings are an optional `filterEditor` group on `Labels`, typed as
    `FilterEditorLabels`, and their English defaults ship in the dialog's chunk instead of in
    `defaultLabels`. The initial load had about 190 B left, and 29 strings a viewer never sees
    don't belong in it. Only the button's label and the download-failed message are new keys
    of `defaultLabels`.
85. The dialog has a `role="status"` line of its own for "Filter added", "Removed Region" and
    "Fix 2 fields to continue." The dashboard's live region (decision 60) is outside the modal
    `<dialog>` and inert while it is open, so nothing said there would be heard. "Filters
    updated" is said by the dashboard's region, after the dialog has closed.
86. Built to the whole design, the chunk measured 4.93 kB, and 4.85 kB after the two cuts the
    design itself allowed (the help text under Name, and how many widgets read a filter in
    the "Removed" message). The budget is 4.5 kB (decision 72), so this release also leaves
    out Move up and Move down, shows a date range's default as two labelled date inputs
    instead of one group, and says "A dashboard takes up to 50 filters." in the status line
    when Add filter is pressed at the limit, not under the button. It keeps everything that
    protects a saved dashboard: the lock in decision 83, choices set in code that the text box
    can't express staying read-only, unknown keys surviving, and an untouched variable being
    written back as the same object. Whether to raise the budget to about 5 kB and put the
    rest back is the owner's choice; the roadmap lists what is waiting.
    The dialog has its own `<dialog>` shell, a dozen lines that repeat `ModalDialog`. Importing
    `ModalDialog` from both lazy chunks makes esbuild move it into a shared `chunk-*.js`, which
    the "initial load" entry counts (decision 80), and that entry has no room for it.
    For the same reason the dialog checks a number default with the wizard's `checkValue`:
    without that import esbuild splits the shared field chunk in two.
    Measured: the dialog's chunk is 4.46 kB of 4.5 kB, the wizard chunk is unchanged at
    6.29 kB, and `styles.css` is 3.64 kB of 12 kB. The initial load is 13.95 kB of 14 kB, up
    from 13.81 kB for the button, the loader and two labels. It fits because a comment that
    esbuild was keeping in the bundle moved out of an expression and the undo and redo
    update lost a duplicated branch.

## Adoption: frameworks, examples and releases

The owner's goal on 2026-12-10: other people can pick tileloom up and use it, and the examples and
docs show how. Before this, the published build could not be imported into a Next.js server
component, there were no example apps, and ten versions had gone out in one day.

87. Four frameworks get a tested example app and a guide on the site: Next.js (App Router),
    TanStack Start, React Router 7 in framework mode, and a Vite single-page app. "Supported"
    means one thing: that framework's example builds and passes a browser smoke test in CI
    against the packages from the same commit. The README and the site carry a table of the
    framework versions the examples run on.
88. The `@tileloom/react` and `@tileloom/widgets` builds start with `'use client'`, so
    `<Dashboard>` can be imported straight into a server component. Core's build doesn't, so
    data sources, validation and actions can run on the server.
89. Server rendering comes in two steps. First, a dashboard renders on the server without an
    error, a warning or a hydration mismatch: the tile frames and loading states come from the
    server and the data loads in the browser. Second, widget data fetched on the server and
    handed over through the existing `queryClient` prop, which needs a helper that lists a
    dashboard's queries. The second step waits for the Next.js and TanStack Start examples,
    because they are where it gets tested.
90. The examples live in `examples/<framework>` in this repo. Each is a standalone app, outside
    the pnpm workspace, that installs tileloom from npm the way a reader would, so
    `npx degit tebinraouf/tileloom/examples/next` gives a working copy. CI builds every example
    against the packages built from the same commit and runs its smoke test.
91. All four examples are the same dashboard, so a reader can compare frameworks. Each has a real
    server and no database: data sources call the framework's own server endpoints, the saved
    dashboard is loaded on the server and saved through a server action or function, and a
    made-up signed-in user supplies the context and decides which actions are registered.
    Storage is a JSON file. No auth library and no database driver, so an example runs with one
    command and the tileloom part isn't buried.
92. No `create-tileloom` scaffolder; copying an example is the starting point. The README and the
    site say a framework is supported only once its example is green in CI.
93. Releases go out twice a week, on Tuesday and Friday (UTC), each collecting the changesets on
    main. Reviewed work still lands on main as it's finished. A fix for a security vulnerability
    in a published version is released at once. The Release workflow publishes nothing while
    changesets are waiting, and opens no "Version packages" pull request (decision 3).
94. The README states the stability policy. While tileloom is 0.x, a minor version can change
    the API and the changelog says how to move over. A saved dashboard always migrates forward.
    1.0 comes when all four examples are green in CI, every page in `docs/site-plan.md` is live,
    and four weeks have passed with no breaking change to the public API or the dashboard JSON.
95. A weekly scheduled agent keeps the examples on the current framework versions: it updates
    them, builds and smoke-tests them, fixes what broke, and updates the guides and the versions
    table. When the fix belongs in tileloom itself it adds a roadmap item for the pipeline. It
    has no end date.
96. Adoption work goes ahead of new features on the roadmap.
97. To help people find and judge tileloom: an "Is tileloom for you?" page that says when a
    plain grid library, an embedded BI tool or an internal-tool builder fits better; npm
    keywords and descriptions; a real HTML file per docs page so search engines index them; and
    a social preview image. Launch posts are not being drafted for now.
98. Questions go to GitHub Discussions, linked from the README and the docs. Issues stay for
    bugs and feature requests.
99. How decision 88 was built. `'use client';` is the first line of every JavaScript file the
    two packages' `exports` maps point at, ESM and CJS: 2 files in `@tileloom/react` and 12 in
    `@tileloom/widgets`. Shared and lazy chunks don't get it, because they are only reachable
    through an entry file and the lazy chunks have little room left in their budgets.
    `scripts/add-use-client.mjs` adds the line after tsup runs: with `treeshake` on, Rollup
    drops a tsup `banner` and warns that the directive was ignored. The script reads the file
    list from the package's own `exports`, so a new entry point gets the line too, and it
    prepends one `;` to the source map's `mappings` so the map stays exact.
    `tests/build-output.test.ts` reads `dist/` and the exports maps, and fails if an entry
    lacks the line or a core file has it. The initial load measures 13.96 kB of 14 kB with the
    line, up from 13.94 kB. One gap is known. The ESM entry of `@tileloom/react` keeps
    `export * from '@tileloom/core'` and `'@tileloom/core/actions'`. Turbopack accepts that in
    a client module. webpack in Next.js does not, and stops with "unsupported to use "export
    \*" in a client boundary". Naming the 57 re-exports makes webpack accept it and brings the
    initial load to 14.23 kB. Moving the component code into a chunk behind an `index.js`
    without the directive came to 14.16 kB when the designer tried it. Both are over the 14 kB
    budget, so the choice is the owner's and the roadmap lists it. Until then an app's own
    `'use client'` wrapper works on webpack as it did before.
    On 2026-12-11 the owner chose to name the re-exports and raised the initial-load budget
    from 14 kB to 14.5 kB for it, so a Next.js app on webpack needs no wrapper.
    Built, the initial load measures 14.16 kB. `tests/build-output.test.ts` fails if a built
    react entry uses `export *` (or, in the CJS build, the loop tsup turns it into), or if a value or type that core or
    `@tileloom/core/actions` exports is missing from `@tileloom/react`, so a new core export
    can't be forgotten. Checked in a fresh Next.js 16.5.1 app: a server component that renders
    `<Dashboard>` fails `next build --webpack` with 0.9.0 and builds with this change, and the
    Turbopack build still passes.

## Server rendering

Decided on 2026-12-10, while building the first step of decision 89.

100. Until a dashboard has measured its container, tileloom places the tiles itself with a CSS
     grid. That covers the server, hydration, and the first commit of an app that only renders
     in the browser. react-grid-layout mounts after the first measurement, into the same
     places. It can't be the one to render on the server: its grid calls `useLayoutEffect`,
     which React 18 warns about there, it needs a width in pixels that a server doesn't have,
     and its own advice for servers (`measureBeforeMount`) is to render no grid at all.
     Guessing a width (it defaults to 1280px) made narrow pages overflow until the scripts ran
     and then slide into place.

- Each tile wrapper carries its cell for all five breakpoints as custom properties (`--lg` to
  `--xxs`, each a `grid-area`; since decision 197 a row span plus `--lg-x` and `--lg-w` and so
  on), and container queries on `.tl-root` pick one. The widths,
  column counts and 12px gap repeat react-grid-layout's. Measured in Chromium at eleven widths
  from 390px to 1600px, on both sides of every breakpoint, left-to-right and right-to-left: no
  tile moves by more than 1px at the hand-over, and the page never scrolls sideways.
- The cells are built from numbers that `loadDashboard` has checked to be whole, and set through
  React's `style` prop. No `<style>` element is generated, and nothing else from the dashboard
  JSON reaches a style.
- `.tl-root` is now a size container (`container-type: inline-size`), so it no longer has a
  width of its own to give a shrink-to-fit parent. That was already unreliable, because the
  measured grid is absolutely positioned. A widget's own unnamed container query now finds the
  dashboard if nothing nearer is a container.
- Before the hand-over a layout is put through the same steps react-grid-layout applies when it
  draws: tiles that stick out of the columns are brought inside, then everything is packed
  upward. Derived `md` and `sm` layouts and hand-written `lg` layouts are often not packed, and
  without this tiles jumped by a row or more at hydration. The grid gets the packed layout too.
  A layout entry whose widget isn't in `widgets` (a host that filters widgets by permission
  can leave one) is dropped first, because react-grid-layout packs only the tiles it draws.
  The saved layout keeps the entry until someone moves or resizes a tile at that breakpoint.
  A breakpoint override that leaves a widget out can still only come from hand-written JSON;
  CSS places that tile automatically and it moves when the grid takes over.
- Nothing is fetched or run before the measurement: no data source and no action, and no
  widget component unless its data is already in the cache (decision 149).
  `useWidgetData` answers "loading" (or "waiting", which needs no request) and passes TanStack
  Query a `skipToken`. A form tile, whose component is `React.lazy`, shows "Loading" as well;
  rendering it at once made `renderToString` hand a Suspense boundary to the browser, which
  React reports as a recoverable error. A tile whose data source isn't registered shows
  "Loading" first and its error after, and edit mode's tile controls arrive with the grid, so
  the pre-measure grid has nothing that takes focus. The toolbar and the filter bar are the
  same DOM nodes before and after, so focus and typed text in them stay.
- The filter bar's one-column layout is a container query too (`.tl-filters`), where it used to
  depend on the measured width. Those rules sit in the `utilities` layer after Tailwind's, to
  win over `tl:w-48`. The Reset button lines up with the controls through a top margin of one
  line plus the label gap, which replaced a spacer element.
- Two `useLayoutEffect` calls of tileloom's own became `useEffect`. Each only refreshed a ref
  that later events and a 400 ms timer read.
- Right-to-left: the grid's columns run left to right in both directions, before and after the
  measurement, and tile content keeps the page's direction. `left: 0` on `.react-grid-item`
  fixes a bug that was there without server rendering: in a right-to-left page the measured
  tiles started from the right edge and were pushed off screen. Mirroring the grid is left for
  later. (Amended by decision 197: the CSS grid no longer sets a direction or uses `:dir()`.
  It places each tile with a physical left margin in one column, so the tiles take the
  page's direction in every browser and after any build tool, and view mode keeps that grid
  after the measurement.)
- Tests. In `packages/react/src`, a file that runs without a DOM renders every state with
  `renderToString` and `renderToPipeableStream` and fails on any `console.error`,
  `console.warn`, Suspense marker or data source call; another hydrates the same HTML in jsdom
  and fails on a recoverable error or changed markup. Both check that their detector trips on a
  deliberate mistake. `tests/ssr.test.ts` does the same against the built package in plain
  Node, on React 19 and on React 18. React 18.3.1 lives in a private workspace package
  (`tests/react-18`), and a `module.registerHooks` resolve hook sends every `react` and
  `react-dom` import and require to it, including those of tileloom's dependencies, so only
  one React is loaded. That hook needs Node 22.15.
- Data fetched on the server was left for the second step of decision 89. It is decisions 147
  to 152, and it changed two things said above: a widget component does render before the
  measurement when the `queryClient` already has all of its data, and such a tile no longer
  shows "Loading" for the pre-measure commit.

## Example apps

Decided on 2026-12-10, while building `examples/vite`, the first of the four examples in
decision 87. The next three reuse all of this.

101. Everything in an example that isn't about its framework lives in a `shared/` folder: the
     catalog and schemas, the starter dashboard, the made-up user, the sample data, the
     JSON-file store, and what each endpoint does, as plain functions that take a user and
     unchecked input and return a status and a body. The folder is a copy in every example,
     identical byte for byte, not a package or a symlink, because decision 90 wants one folder
     to be a working app after `degit`. `pnpm check:examples` compares the copies and fails on
     a difference. A framework then writes only transport around those functions, so the input
     checks people will copy are written once. The page, the browser-side data sources and the
     action aren't in `shared/`; decision 123 says why.
102. Examples use npm and have no lockfile. Each depends on tileloom with the range
     `>=A.B.C <1`, which gives a fresh copy the newest 0.x. `^0.8.2` would keep a reader on
     0.8.x after 0.9.0 ships, while the example on main has moved on. A.B.C is the oldest
     version the example's code runs on and is raised in the change that needs a newer API.
     A committed lockfile would pin readers to the tileloom of the day it was written. Other
     direct dependencies are pinned exactly, and the weekly agent of decision 95 moves the pins.
103. CI tests an example against the packages from the same commit without committing anything
     that would break a copy. `scripts/examples/test.mjs` packs the three packages with
     `pnpm pack`, copies the example to a temporary folder, and in the copy's `package.json`
     points each `@tileloom/*` dependency at its tarball, with npm `overrides` so the
     `@tileloom/core` that `@tileloom/react` depends on comes from the tarball too. After
     `npm install` it checks that each package is installed once, at this commit's version,
     then runs `npm audit` and `npm run build`. The folder in `examples/` is never changed.
104. One browser smoke test covers every example, and it lives at the repo root
     (`scripts/examples/smoke.mjs`), not in the examples. All four are the same dashboard, so
     one test can't drift and a copied example carries no Playwright. A new example needs no
     test code as long as it saves in a way the test already knows (decision 127). It runs the
     production build as a manager, as a viewer and with a damaged saved file, fails on any
     console error or warning, page error, failed request or response from 400 up, sends the
     server bad requests by hand, and runs two fast-check properties against the endpoints.
     Playwright is pinned to 1.66.0 in the root devDependencies (decision 129).
105. An example is a folder under `examples/` with a `package.json`. Its contract: a
     `README.md`, `"private": true`, a `build` script that also type-checks, and a `start`
     script that serves the built app, reads `PORT`, `DASHBOARD_FILE` and `DEMO_USER`, and
     listens on 127.0.0.1 unless told otherwise (decision 126 covers `HOST`). The smoke test
     needs nothing else from it, and a new folder is picked up without a change to CI.
     `examples/README.md` has the full list.
106. The Vite example's server is `node:http` with no framework, written in TypeScript that
     Node runs itself (type stripping, on by default from Node 22.18). There is no server
     dependency, no `tsx` and no server build step, and nothing stands between the reader and
     the request handling they need to understand. The cost is `engines.node >=22.18` and
     erasable syntax only, which the example's `tsconfig.json` enforces. Static files are
     listed once at start and a request is a lookup in that list, so no file path is ever built
     from a request.
107. In development the example's API runs inside Vite's dev server, through a small plugin
     that adds the handler as middleware. `npm run dev` is one process on one port, with no
     proxy and no second command. `npm start` runs the real server on the built files, and that
     is what CI tests.
108. Who the user is comes from the server's environment: `DEMO_USER=viewer npm run dev`. The
     page has no user switcher, because the thing the example has to show is that identity
     never comes from the browser. The server works out what the user may do and checks it on
     every request; the page only learns it, from `GET /api/session` or from a prop the server
     passes (decision 125), to decide what to show. On a write, permission is checked before
     the body is read where the example reads the body itself, so a viewer learns nothing
     about the validation behind it.
109. `pnpm verify` runs `pnpm check:examples`, which only reads files. It doesn't run
     `pnpm test:examples`, which needs an `npm install` for each example and a browser. CI runs
     that as its own `examples` job on every push, next to `check`.
110. An example's page reads the body of every response, a 204 included. Chromium 153, the
     build Playwright 1.63.0 downloads and CI ran until decision 129, reports some finished
     `fetch` requests as cancelled (`net::ERR_ABORTED`). It does so in two cases. In the first
     the body is empty and the page never reads it, whatever the server, the method, the
     status or the caching headers. The second has three parts: the response has
     `Cache-Control: no-store`, the page reads the body through a stream reader (a
     `getReader()` loop), and the reader gets the last data before the end of the HTTP
     message arrives. A body read with `text()` or `json()` is reported correctly. Nothing is
     lost in either case: the request finished and only the report is wrong. Chromium 158, 159
     and 160 report both as finished, and CI now runs Chromium 160, the build Playwright
     1.66.0 downloads. The smoke test of decision 104 counts a cancelled request as a failure
     and keeps doing so, so the fix for the first case went into the example's `src/api.ts`,
     where a copy inherits it. It stays there, because a copy may be tested with an older
     browser. The second case was not the example's to fix (decision 129). To test with CI's
     browser, use the Chromium that `pnpm exec playwright install chromium` downloads, not
     another one already on the machine.

## App-level state

Decided on 2026-12-11. An app with many dashboard pages repeats the same state code on every
page: load the dashboard, show loading and error states, save it, keep the registries stable,
mirror filters to the URL and guard unsaved edits. The examples' `App.tsx` is mostly that code.
These decisions move it into tileloom as layers an app opts into. The `<Dashboard dashboard=…>`
props API stays as it is and keeps working without any of them. The designs they borrow from:
tldraw's `persistenceKey` (persistence with no setup, a store to swap in for a real backend),
nuqs's router adapters (URL state on every framework), Puck's `createUsePuck` (a selector hook
into the editor's store) and TanStack Query's persisters (the library calls the app's adapter).

111. Setup is split by how often it changes. `createTileloom(config)` takes the widget types,
     data sources, actions, context schema and labels. It runs once at module level, so the
     registries are stable by construction and data source ids are typed. It returns `Provider`, `Dashboard` and the
     hooks below. `<tl.Provider context storage queryClient>` sits at the app root and holds what
     can change while the app runs. The provider can narrow the registered actions for the
     current user (`allowedActions`); it can't add any.
112. tileloom calls a storage adapter the app gives it, with `load`, `save` and the optional
     `list`, `create`, `rename` and `remove`. Each gets an abort signal, and `save` gets the last
     revision (decision 113). The app's backend still holds the data, and data sources still
     do all data fetching; tileloom only calls these functions. It ships
     `localStorageAdapter()` and `httpAdapter(baseUrl)`. With storage set, a page is
     `<tl.Dashboard id="sales" />`: tileloom loads it with `loadDashboard`, shows loading, error
     and retry states, falls back with a notice when the saved JSON is unreadable, and saves.
     Passing `dashboard` instead of `id` keeps today's behavior.
113. `load` may return a revision (an etag or an `updatedAt`), and `save` gets the last one
     back. An adapter that detects a conflict throws `DashboardConflictError`; tileloom keeps
     the edits and says the dashboard changed elsewhere. An adapter that ignores revisions works
     as before, last save wins.
114. Filters can live in the URL: `filtersInUrl` on the provider or a dashboard, with one small
     adapter per router as subpath exports (Next.js, TanStack Router, React Router, plain
     `history`). Values read from the URL go through the same checks as `initialVariables`
     (decision 57). Each adapter is tested by its framework's example.
115. Unsaved edits: tileloom warns on tab close and reload (`beforeunload`) while a dashboard
     has unsaved changes. In-app navigation is the app's: `useDashboard((s) => s.dirty)` feeds
     the router's own blocker, with a snippet in each framework guide. The URL adapters don't
     block navigation, because blocking APIs differ most between routers.
116. `useDashboards()` lists, creates, renames and removes dashboards through the adapter,
     cached with TanStack Query. tileloom ships no list or navigation UI; the examples show one.
117. `useDashboard(selector)` reads one dashboard's state (dirty, saving, mode, variables, the
     draft) and its actions (save, cancel, undo, redo, setMode), re-rendering only when the
     selected value changes. Inside a dashboard it needs no id; elsewhere it takes one.
118. Internally each dashboard keeps its state in one TanStack Store with named actions
     (`dashboard-store.ts`): the mode when it isn't controlled, the draft and its undo history,
     the saving status and the viewer's filter values. It replaced the separate editor and
     filter stores. Callbacks to the host (`onChange`, `onSave`, `onVariablesChange`) stay in
     the component. Dialog and focus state that only the component's own markup uses stays in
     `useState`. `useDashboard` reads this store. It was built first.
119. Server rendering: on the server a framework can call the adapter itself and pass the
     result as `initialDashboard` next to `id`, so the first paint has no loading state. The
     two-step rendering of decision 89 is unchanged.
120. Filters shared across dashboards (one date range kept while moving between pages) are
     planned but come later. They need a rule for two dashboards that declare the same variable
     differently.
121. The new layers live in `@tileloom/react` as their own entry points where they would add
     to the initial load (the adapters and the router bindings), so an app that doesn't use them
     doesn't download them. The size budgets stay as they are.
122. This is built in the owner's session in parallel with the scheduled pipeline, which keeps
     working through the adoption list. The examples are rewritten on the new API once it ships,
     as the before and after.

## The Next.js example

Decided on 2026-12-11, while building `examples/next` on Next.js 16.5.1.

123. The page-side files stay out of `shared/`, which settles the question decision 101 left
     open. `data-sources.ts`, `actions.ts` and `api.ts` are copied from `examples/vite/src/`
     into `examples/next/client/` and are identical byte for byte, because both folders sit one
     level deep and both examples serve the same `/api/stores/...` paths. They are the browser
     half of one transport, and the TanStack Start example is expected to replace them with
     server functions, so they can't be "the same in every example". The page itself differs
     by design. At first nothing checked that the copies stay equal. Since decision 202,
     `tests/examples-api.test.ts` fails when the four copies of `api.ts` differ; the copies of
     `data-sources.ts` and `actions.ts` are still compared only by a reader who diffs them.
124. In the Next.js example `<Dashboard>` sits in one client component, `client/dashboard.tsx`.
     Rendering it straight from the server component works, but then `onSave` is the server
     action itself and the page needs `refresh()` to show what was saved. After a save tileloom
     leaves edit mode and shows its `dashboard` prop, and the refreshed prop arrives later: a
     prototype showed the old dashboard for one painted frame. The client component keeps what
     was saved in state, as the Vite example does. It also turns the action's returned refusal
     into the rejection `onSave` expects, and it filters the actions by session. Data sources,
     actions and labels hold functions, which a server component can't pass, so they are
     defined there too.
125. The Next.js example has no HTTP endpoint for the session or the dashboard. The server
     component reads both and passes them as props, and a server action saves. `/api/session`
     and `/api/dashboard` would be code the page never calls. For the typed session the page
     needs, `shared/session.ts` gained `sessionFor`, and `getSession` in `shared/handlers.ts`
     returns its result; the Vite example behaves as before. The action takes `unknown` and
     returns the status and body `PUT /api/dashboard` has elsewhere. It returns an expected
     refusal and doesn't throw it, because Next.js turns a thrown error into a 500 with a
     masked message. Two things differ from the Vite example because of the framework. Next.js
     has read and decoded the action's body, up to 1 MB, before the function runs, so
     permission is the first thing the function checks, not something checked before the body
     is read. And a wrong `DEMO_USER` is found on the first request, not at start: the page
     answers 500 with `app/error.tsx`, and the terminal has the message. "Log a sale" stays a
     route handler, so the roadmap's "data sources call route handlers" holds end to end and
     the three `client/` files match Vite's.
126. `next start` takes its port from `PORT` but its address only from `--hostname`, and
     listens on every interface by default. The example's `dev` and `start` scripts pass
     `--hostname 127.0.0.1`, and `npm start -- --hostname 0.0.0.0` listens elsewhere, because
     the last flag wins. A wrapper script that reads `HOST` and spawns Next.js was rejected: it
     is plumbing no Next.js reader would keep. So the contract of decision 105 no longer
     names `HOST`. An example listens on 127.0.0.1 by default and is told otherwise through
     `HOST` where it has its own server, or through its framework's flag where it doesn't.
     `scripts/examples/test.mjs` still sets `HOST=127.0.0.1` for the examples that read it.
127. The smoke test of decision 104 no longer assumes how the dashboard is saved. It records
     the page's own save request, whatever carries it. When that is `PUT /api/dashboard` it
     runs the checks it always ran, unchanged, including the 405 with `Allow`. Otherwise it
     sends the recorded request again by hand with other text where the title was: once valid,
     to prove a replay reaches the save; then invalid, too large, over 1 MB and not valid JSON,
     each of which must leave the file byte for byte as it was; then ten at once; then 50
     titles made up by fast-check, after which the page must show the saved file with no
     notice. The viewer pass replays the manager's save and the file must not change. An
     unchanged file proves a refusal only if the replay got as far as the save, so the
     viewer's valid replay must also be answered with a status above 0 and below 400: Next.js
     answers a refusal the action returns with 200, and a replay it turns away before the
     action runs with a 4xx. A framework that answers a refusal itself with a 4xx will need
     another proof. The recorded body is in the framework's own encoding, so the server may
     not read the swapped text as plain JSON. React takes a string that starts with `$` as an
     escape: a title of `"$$x"` is saved as `$x`, and one that starts with `$u` or `$H` becomes
     `undefined` and is saved as a dashboard with no title, which is valid. So the fast-check
     property accepts a saved title that is text or missing and nothing else, and those
     strings stay in as fuzz. A status is checked in three replays, all of them valid saves:
     the first one, the ten at once and the viewer's. A refusal's status isn't checked, because
     a framework answers a refusal its own way: Next.js answered 200 for a returned refusal and
     500 for a body it wouldn't read. An example gets these replay checks only if it has no
     `PUT /api/dashboard`: if it answers that address with anything but 404 or 405 while its
     page saves another way, the test fails. The by-hand checks that every example shares grew
     by four on the sales route and the reads: damaged JSON (400), a body over 4 kB (413),
     `text/plain` (415) and `DELETE` on a read (405). `test.mjs` waits for `GET /` to answer,
     not `/api/session`, which only some examples have.
128. A 405 carries an `Allow` header only where the example writes the 405 itself. Next.js
     answers a method a route doesn't export with a 405 that has no `Allow`, and the example
     doesn't add handlers for the other methods just to set it. The smoke test checks the
     status on every example and the header only on those with `/api/dashboard`. Next.js also
     answers a malformed percent-encoding in a path with its own plain-text error where the
     Vite example answers 400; the example leaves that alone too.
129. Playwright moved from 1.63.0 to 1.66.0, because CI's `examples` job failed now and then
     on this example's save. The smoke test reported `net::ERR_ABORTED` for the server action's
     POST although the save had worked. The cause is the second case of decision 110, in
     Chromium 153. A server action's response carries `Cache-Control: no-store`, which Next.js
     sets and writes over a replacement from `next.config.ts`. React reads the response with a
     stream reader, and the end of the chunked message comes in a later write than the data.
     None of the three is in the example's hands. A raw socket server with no framework showed
     the same: with `no-store`, a reader loop and the end 5 ms after the data, Chromium 153
     reported 60 of 60 requests as cancelled, and none without `no-store` or with `text()`. On
     the built example it reported 4 of 300 saves as cancelled. Chromium 160, which Playwright
     1.66.0 downloads, reported 0 of 60 and 0 of 1,150 saves, and it still reports a request
     the page aborts as failed. Four ways out were weighed. Saving through a route handler
     would reverse decision 125 and shape the example around one old browser. An exception in
     the smoke test for a cancelled POST would weaken the check of decision 104 for every
     example, and a save that really was cancelled would pass. Leaving the job to fail now and
     then makes a red build something people rerun. Moving Playwright changes no example and
     no check, and CI tests with a current Chromium. The cost is local: each Playwright
     release looks for its own Chromium build, so a machine that has the old one runs
     `pnpm exec playwright install chromium` again. 1.66.0 was the newest release and a day
     old. If it has to be backed out, 1.65.2 with Chromium 159 passed the same raw-socket
     check.

## The TanStack Start example

Decided on 2026-12-11, while building `examples/tanstack-start` on `@tanstack/react-start`
1.170.1 and `@tanstack/react-router` 1.171.0.

130. The data sources and "Log a sale" stay on server routes, and only loading and saving are
     server functions. This replaces what decision 123 expected, that this example would turn
     the browser-side files into server functions. A server function's address is
     `/_serverFn/<id>`, and the smoke test of decision 104 requires the page itself to ask for
     `/api/stores/harbor/revenue`, to refetch with `category=food` in the address, and to get
     a 201 from `POST /api/stores/harbor/sales`. Data sources behind server functions could
     pass only if those checks were loosened for every example. Decision 91 already describes
     this split: data sources call the framework's own server endpoints, and the dashboard is
     saved through a server action or function. So `client/data-sources.ts`, `client/actions.ts`
     and `client/api.ts` are the same files, byte for byte, as in the other two examples, and
     the server routes under `src/routes/api/` are transport around `shared/handlers.ts`.
131. The `/` route's loader calls `loadPage`, a server function that returns the session and
     the saved dashboard. It catches what goes wrong, logs it with `console.error` and throws
     `new Error("The dashboard couldn't be loaded.")`. TanStack Start sends a thrown error's
     message to the browser, so the message of the real error (a file path, say) would reach
     the page; the terminal is where the example's README points. The new error has no
     `cause` either. Start 1.170.1 sends only the message, on the server-rendered page and in a
     `/_serverFn/` answer alike, but the fixed sentence shouldn't depend on that, so the one
     line carries an `eslint-disable` for `preserve-caught-error` with the reason. The route's
     error component never renders `error.message`, and its Try again button calls
     `router.invalidate()`. `saveDashboard` catches and logs the same way; decision 132 has
     what it does next.
132. `saveDashboard` is a POST server function whose validator passes its input through as
     `unknown`. Checking in the validator would run before the handler asks who is signed in,
     and someone who may not save would learn what a valid dashboard looks like from the
     refusals. The handler calls `putDashboard(currentUser(), data)`, which checks permission,
     then runs `loadDashboard`, then the size limit. It returns a refusal and doesn't throw it,
     as in decision 125, and `client/dashboard.tsx` turns anything but 204 into the rejection
     `onSave` expects. What `currentUser()` or the write throws (a `DEMO_USER` that isn't a
     user, a folder that can't be written) is caught and logged with `console.error`, as in
     decision 131, and returned as `{ status: 500, error: "The dashboard couldn't be saved." }`.
     Uncaught, the error's own message, with the file's path or the `DEMO_USER` value in it,
     reached the browser inside an HTTP 200 and nothing was logged. The return type is `SaveResult`, a status and an optional sentence, not
     `ApiResult`: Start's types refuse a return value with a field typed `unknown`. As in
     decision 124 the page keeps what was saved in state and doesn't call `router.invalidate()`
     after a save.
133. The smoke test learned a second encoding. TanStack Start sends a server function's
     argument in seroval's JSON form, where an object's keys and values travel in separate
     arrays and every value is a node, so the recorded save never contains
     `"title":"Smoke test"`, the text decision 127 swaps. `scripts/examples/smoke.mjs` now
     also accepts the title's node, `{"t":1,"s":"Smoke test"}`, and for a save recorded that
     way writes the replayed title as a seroval node with `serovalNode`. A save that carries
     the plain text takes the path it always took, which is every Vite and Next.js save, and a
     save with neither still fails. Every replay check then means for this example what it
     means for Next.js: a number is sent as a number node, and text that isn't JSON makes the
     body invalid. The viewer's proof of reach holds because `saveDashboard` returns its 403
     inside an HTTP 200. The other way was to send the dashboard as JSON text in a `FormData`
     field, which passes the unchanged test and teaches readers an odd pattern for the test's
     sake; decision 129 refused to shape an example around the test, and a route for the save
     would reverse decision 91 the same way. `tests/smoke-encoding.test.ts` checks the encoder
     against seroval 1.9.1, the version Start installs and now a dev dependency of the repo
     root for this test: for values made up by fast-check, the node equals seroval's own but
     for the ids, and seroval reads it back as the value that went in. That test found
     `1e400`, which `JSON.parse` reads as `Infinity`; the encoder writes seroval's constants
     for it, for `-1e400` and for `-0`.
134. `npm start` runs the srvx command line with four flags: `--prod`,
     `--entry dist/server/server.js`, `--static ../client` and `--host 127.0.0.1`. Without a
     hosting plugin, Start's Vite build gives a fetch handler and a folder of client files,
     and srvx, which Start itself depends on, serves both. `--static` is resolved from the
     entry's folder, hence `../client`. srvx reads `PORT` and listens on every interface by
     default, so the script passes `--host`, and `npm start -- --host 0.0.0.0` listens
     elsewhere because the last flag wins. This is decision 126 again, with `--host` for
     `--hostname`. Nitro was tried in the design prototype and rejected: it was a release
     candidate, it listened on every interface with no flag to change that at start, and it
     writes `.output`, which nothing in the repo ignores. The build script runs `vite build`
     before `tsc --noEmit`, because the build regenerates the route tree the type-check reads.
135. `src/start.ts` adds Start's CSRF middleware for server functions, although Start 1.170.1
     adds the same middleware by itself while an app has no `src/start.ts`. The design expected
     a warning in development without the file; on the installed version there is none, and a
     call with a foreign `Origin` is refused with 403 either way. The file stays because an app
     that adds a `src/start.ts` for any other reason loses the default, and the README's
     advice to widen the filter over the sales route needs somewhere to point. Its comment
     says the default exists.
136. Each server route has an `ANY` handler that answers 405 with `Allow`, and `/api/$`
     answers every other address at or under `/api` with a JSON 404, `PUT /api/dashboard`
     included. Without the `ANY` handler Start answers a method the route doesn't name by
     rendering the page, a 200 with HTML. Because the example writes its own 405s they carry
     `Allow`, unlike Next.js in decision 128. `respond()` sets the `nosniff` header on the API's
     answers, since Start has no config-file headers.
137. `src/routeTree.gen.ts` is committed, so a copy type-checks in an editor before its
     first build. It is generated, so ESLint already skipped it (`**/*.gen.ts`) and
     `.prettierignore` now names it, as the file's own header asks.

## The React Router example

Decided on 2026-12-11, while building `examples/react-router` on `react-router` 7.18.7.

138. The example is pinned to React Router 7.18.7, the `version-7` tag on npm, although 8.5.4
     is `latest`. Decision 87 and the roadmap name React Router 7; moving to 8 is the weekly
     agent's job (decision 95) or the owner's call. No `future` flag for version 8 is set, so
     the build and `npm run dev` print React Router's notices about them. They also print "The
     `envFile` option is deprecated" several times, which is Vite 8 answering
     `@react-router/dev` 7.18.7. The README calls all of it expected. `isbot` is a listed
     dependency because React Router's default server entry imports it; without it
     `react-router build` adds `isbot@^5` to `package.json` by itself. `.react-router/`, the
     generated route types, is ignored and not committed, unlike the route tree of decision
     137: `npm run dev` and `npm run build` both write it, and the `build` script runs
     `react-router typegen` before `tsc`. `vite.config.ts` names the tileloom packages and zod
     in `optimizeDeps.include`. Without it the first page of a fresh copy's first
     `npm run dev` logged two 504s ("Outdated Optimize Dep") in the browser and an unhandled
     rejection in the terminal while Vite found those packages, and then loaded again by
     itself. It worked afterwards, but an error is a poor first thing to show.
139. The data sources and "Log a sale" stay on resource routes, which is decision 130 again:
     the smoke test wants the page to ask for `/api/stores/harbor/revenue`, and the three
     `client/` files stay the same as everywhere else. `app/routes.ts` lists every address,
     with a catch-all that answers the rest of `/api` with a JSON 404, and each resource route
     exports the function it doesn't serve (`action` on a read, `loader` on the sale) as a 405
     with `Allow`. Loading is the page's `loader` and saving is its `action`. React Router
     hands an action the request with its body unread, so the action checks permission before
     it reads anything and `withBody` stops at 256 kB, as the Vite example does. Next.js and
     TanStack Start have read the body by the time the function runs (decisions 125 and 132).
     Neither the loader nor the action has a try/catch. `npm start` logs what they throw in
     the terminal and sends the browser "Unexpected Server Error", so they don't replace the
     error with a fixed sentence as decision 131 does. That holds only while `NODE_ENV` is
     `production`, which `server.js` sets when it is unset (decision 142). React Router
     sends the message and the stack to the browser in any other mode, `npm run dev`
     included, and the README says so.
140. The save goes through `useFetcher`. `onSave` has to return a promise that rejects when
     the save fails, and a fetcher reports through `fetcher.state` and `fetcher.data`, so
     `client/dashboard.tsx` keeps the promise's `resolve` and `reject` in a ref and settles
     them in an effect, once the fetcher is idle again and has an answer. Two shorter ways
     were measured in the design prototype and rejected. Reading `fetcher.data` straight after
     `await fetcher.submit()` can run before React has rendered the answer: a failed save read
     the 204 of the save before it and reported success, and the edits were gone. Resolving
     when `submit()`'s promise resolves showed the old title for one frame, the flash of
     decision 124. With the effect, the fetcher goes back to idle in the same commit as the
     loader's fresh data. The dashboard is sent as JSON text, with the fetcher's `encType` set
     to `application/json`, because React Router's type for a JSON body wants index
     signatures that tileloom's dashboard types don't have. On the wire it is plain JSON.
141. `clientAction` and `shouldRevalidate` are there to keep unsaved edits. In React Router an
     action that throws, or a request that never reaches the server, renders the route's
     `ErrorBoundary` in place of the page, and the dashboard and its draft are unmounted.
     `clientAction` wraps the call to the server and returns either as `{ status: 0 }`, a
     failed save. `shouldRevalidate` runs the loader again only after a 204: after a refusal
     there is nothing new to load, and a loader that failed then would take the page the same
     way. The action returns its refusal inside an HTTP 200 and doesn't throw it, for the
     reason above and because the viewer's replay in the smoke test needs a status below 400
     to prove the action ran (decisions 125 and 127). The page keeps no copy of the saved
     dashboard in state, which departs from decision 124: after a save React Router runs the
     loader again and the `dashboard` prop is what the server has. If that loader fails, the
     error screen shows; nothing is lost, because the save was written, and Try again shows
     it. The load `ErrorBoundary` is on the route and not the root, so the document stays
     mounted and Try again, which calls `revalidate()`, swaps only the route. The root's
     `ErrorBoundary` is for an address with no page. Its link is a plain `<a href="/">`: a
     `<Link>` out of the root boundary made React warn about a script tag in development.
     Neither boundary renders the error's message.
142. `npm start` runs `server.js`, about a dozen lines on `@react-router/express`, and not
     `react-router-serve`, the template's default. `react-router-serve` reads `HOST`, but
     with `HOST` unset it listens on every interface and has no flag for it, and the examples
     listen on 127.0.0.1 unless told otherwise (decisions 105, 126 and 134). Three ways to
     keep it were rejected: `HOST=127.0.0.1 react-router-serve` in the script doesn't run on
     Windows, `cross-env` is one more dependency and the user couldn't override it, and a
     wrapper that imports the command's file by path breaks when the package moves it. The
     Express adapter is React Router's documented custom server and is where a real app would
     add headers. So this example reads `HOST`, like the Vite one. Because `server.js` is
     plain JavaScript, the root ESLint config gives `examples/*/server.js` Node's globals,
     and `build` and `.react-router` under an example are ignored by ESLint, Prettier and the
     copy `test.mjs` makes. The same block as the TypeScript files gives it the `no-eval`
     rules. Leaving `react-router-serve` lost four things it does. The first is
     `process.env.NODE_ENV ??= 'production'`, and the first version of `server.js` didn't
     have it: React ran its development build, and Express's default error handler answered
     a request with `Host: [` with a stack and the server's paths, because
     `@react-router/express` builds a URL from that header before React Router's own error
     handling starts. `server.js` now sets `NODE_ENV` before it imports
     `@react-router/express`, with a dynamic `import()`. A static import would run first, and
     React chooses its build when it is first imported: with the line below the imports the
     server loaded React's development build and `react-dom/server`'s production one, and
     every page answered 500. `server.js` also ends with an error handler that logs the
     error and answers "Unexpected Server Error" as plain text, so the answer doesn't depend
     on `NODE_ENV`. A user's `NODE_ENV=development npm start` is respected: React Router
     then sends a loader's stack, and the Express handler still doesn't. The smoke test
     sends every example a `Host` of `[` and an empty one and fails on a stack in the
     answer. The other three losses are left out on purpose: gzip (`compression`), a request
     log (`morgan`) and source maps in stack traces (`source-map-support`). Each is a
     dependency, and a real app's proxy or host does the first two.
143. The smoke test replays a recorded save to the address the page used, query string
     included. React Router sends the save to `/_root.data?index`, and `?index` is what picks
     the index route's action; without it the replay reached the root route and got a 405.
     The other examples' saves have no query string, so nothing changes for them. The title
     travels as plain JSON, so decision 133's second encoding isn't used. The viewer's proof
     of reach holds as it does for Next.js: the action answers 200 with the 403 inside, and a
     replay that misses the action gets a 405, or a 400 from React Router's check of the
     `Origin` header on a page's action.

## The README's Works with table and npm metadata

144. The README's Works with table is generated, not typed. `scripts/check-readme.mjs` builds it
     from each example's `package.json`: the exact versions in `dependencies` or
     `devDependencies`, and `engines.node`. `pnpm check:readme`, which `pnpm verify` and CI run,
     fails when the table differs, and `--write` rewrites it. The script has one entry per
     example folder. It fails when a folder has no entry or an entry has no folder, when a
     version isn't an exact pin, and when the section doesn't name every example folder. So a
     new example can't be left out of the README and a version bump can't leave the table
     behind. The check compares cells, and Prettier owns the column padding. The table on the
     site is not checked against it.
145. npm keywords carry no framework names. A keyword is frozen into each published version, so
     it couldn't be withdrawn if an example went red (decision 92). `@tileloom/core` drops
     `react`, `grid` and `widgets`, so a search for a React dashboard finds `@tileloom/react`.
     No `embedded-analytics`, `bi` or `admin-dashboard` either: tileloom is not a BI tool
     (decision 97). Each package also gets `homepage` and `bugs`.
146. npm shows each package's own README, not the root one. The core and react READMEs say what
     the package is and link to the root README's Works with and Stability sections, the docs
     and Discussions, with absolute links because relative ones don't resolve on npm.

## Fetching widget data on the server

Decided on 2026-12-11, for the second step of decision 89.

147. `dashboardQueries` lives at a new entry point, `@tileloom/core/queries`, and nowhere else.
     Not in `@tileloom/react`: its entry starts with `'use client'` (decision 88), so Next.js
     would hand a server component a client reference it can't call, and a test fails if the
     react build ever mentions the name. Not in core's main entry: `@tileloom/core` with
     zod/mini is 11.96 kB of its 12 kB. Like `/actions` and `/forms` it carries its own copy of
     what it shares with the main entry (decision 65), `loadDashboard` included, and has its own
     size budget: 4.37 kB measured, 4.6 kB allowed. It is called `queries`, not `server`,
     because it works in a browser loader too.
148. It returns descriptors and fetches nothing: `{ queryKey, queryFn, dataSourceId }`, the
     shape TanStack Query's `prefetchQuery` takes. Core has no TanStack dependency and doesn't
     gain one, and the host keeps the choices: `prefetchQuery`, `fetchQuery` with logging,
     leaving a slow source out by `dataSourceId`, or not awaiting. There is no new prop on
     `<Dashboard>`; the data arrives through `queryClient`, which was already there
     (decision 24).

- One entry per distinct request, in widget order. Two requests are the same when TanStack
  Query would file them under one cache entry, so the helper writes the key the way `hashKey`
  does (JSON with the keys of plain objects sorted) to tell. A key that JSON can't hold, such
  as a BigInt from `context`, is left out: TanStack Query couldn't file it either.
- Left out as well: a query whose data source isn't in the list, and one with a binding that
  has no value yet. The browser shows "Waiting for ..." for the latter without a request.
- The dashboard goes through `loadDashboard` first, as in the component, so an older version
  is migrated and an invalid one gives an empty list. Nothing in the dashboard JSON, `context`
  or `initialVariables` makes it throw. `initialVariables` is read as the prop is: own keys
  only, and a value that doesn't fit its variable falls back to the declared default. Two data
  sources with one id do throw, as they do in `<Dashboard>`; that is the host's code, not data.
- `queryFn` is `executeQuery` with result validation off. The browser still validates in
  development when it fetches again.
- Widget types aren't an argument, so a widget whose type isn't registered has its queries
  listed although the browser never runs them. That costs a request on the server and shows
  nothing wrong.
- The key is built in two places: here, and in `useWidgetData` in `@tileloom/react`, which also
  has its own `variableValues`. Sharing the code needs a public export that both packages can
  reach. Core's main entry is the only candidate, and adding `variableValues` to it put the
  zod/mini bundle 28 B over its budget. It would also have added an export to
  `@tileloom/react`, which must re-export all of core's main entry (decision 99). Importing
  from `@tileloom/core/queries` in the react package would put a second copy of the dashboard
  schema in every browser bundle. So the dozen lines are written twice, and a fast-check test
  in `packages/react` (`dashboard-queries.test.tsx`) holds them together: for generated
  dashboards, context and starting values, including version 1 dashboards, hostile names,
  inherited values and date ranges with extra keys, the keys `dashboardQueries` lists hash to
  exactly the keys a rendered `<Dashboard>` registers for the queries that can run.
- That test is only worth what its generators reach. Its first version declared a select
  variable with a numeric option, which made the dashboard invalid, and bound params to names
  that were seldom declared, so `initialVariables` changed a listed key in about one case of
  200 and five deliberate mistakes in the two copies went unnoticed. The generators now pick
  bindings from the variables a dashboard may declare and starting values that usually fit, and
  the test fails unless a declared variable reached a key in more than 60 of 300 cases and
  `initialVariables` changed one in more than 25. Example tests next to it pin each rule (the
  default, `''` for a text variable, a value that doesn't fit, an inherited value) one at a
  time.

149. Before the measurement (decision 100), a tile draws its widget when the query cache
     already has data for every one of its queries. Nothing is fetched that early; that
     rule stays. Three cases keep "Loading":

- A widget with no queries, such as a form tile. Its component is lazy, and decision 100
  found what rendering it at once does to `renderToString`.
- A widget with a data source that isn't registered, whether or not its key has data.
  Otherwise the data would show and then turn into the "isn't registered" error.
- A widget with only some of its data. The browser then fetches only what is missing.

  The first version also kept "Loading" for placeholder data from an earlier key. A key can
  only change that early in the instant between the first commit and the measurement, and
  there the tile's last data is what a live tile shows too, so the check went.

  A failed refetch held in the cache is not shown as an error before the measurement either:
  the error and its Try again button come with the grid.

150. None of tileloom's own tile buttons before the measurement: no refresh button, and no
     move, edit or remove. The header has a fixed minimum height, so nothing moves when they
     arrive. A widget's own controls are another matter. A table that came with its data has a
     sort button in each column header, and a host widget can have any control, so the
     pre-measure grid can hold things that take focus. (The first version of this decision
     said it couldn't. The review found the table widget's buttons.) The tiles are mounted
     again at the measurement, where react-grid-layout took over until decision 197, so a
     control that had focus would leave it on `<body>`. `<Dashboard>` puts it back:

- The grid drawn before the measurement has a ref. React calls it with `null` while the old
  tiles are still in the document, and that is when `<Dashboard>` notes which tile has focus
  and the place of the focused element among the elements of that tile's body. After the
  commit it focuses the element at the same place in the new tile. It looks for it over ten
  frames, as it already did for the move handle of a newly added widget (one effect does
  both), and then gives up, so a later render can't move focus from wherever the viewer is by
  then.
- The place is counted inside the tile's body, not the whole tile, because the header gains
  the refresh button at the hand-over. Other tiles don't count, because theirs change too:
  "Loading" can become an error with a Try again button in the same commit.
- A widget that draws the same elements for the same data gets focus back on the same
  control. One that draws something else right after mounting gets it on whatever is at that
  place, or nowhere. The widget-types guide says so.
- Only a tile of this dashboard counts, so two dashboards on a page with the same widget ids
  don't take each other's focus.
- Rejected: `inert` on the pre-measure tiles, which would also hide the data from screen
  readers, the point of sending it. Keeping the tiles mounted across the hand-over at the
  measurement, which needs the two grids to share a tree and so undoes decision 100. (Since
  decision 197 view mode stays on the CSS grid after the measurement, and the tiles stay
  mounted at the later hand-over to react-grid-layout, at the first Edit, through portals.
  The measurement still mounts them again, and this mechanism still covers it.) A ref on
  every tile that restores focus inside the commit, which was more exact by a frame and cost
  about 160 B when the initial-load budget had 130 B left; reusing the effect cost about 125 B.
- This rests on React calling a ref with `null` before it removes the element. React 18 and 19
  do. The hydration tests and `tests/ssr-smoke.mjs`, which runs on both, fail if a later
  version stops.
- A screen reader hears the control announced once more when focus lands on the new element.
  Not checked with a real screen reader.

- A prefetched tile is `aria-busy="false"` from the first byte and has no status message.
  tileloom's live region stays empty through server render, hydration and the hand-over, so
  nothing announces "data loaded".
- The widget is still wrapped in its Suspense boundary on the server, so the HTML of a
  prefetched tile has the marks of a finished boundary (`<!--$-->`). Hydration accepts them on
  React 18 and 19 without a recoverable error. Taking the boundary away before the measurement
  would make a host widget that suspends, a `React.lazy` chart for one, throw out of
  `renderToString`. With the boundary such a tile says "Loading" in `renderToString` output and
  is drawn by a streaming renderer. `tests/ssr-smoke.mjs` checks both on React 18 and 19.
- Host widget components now run on the server when their data was prefetched. One that reads
  `window` or `document` while rendering throws there. This only reaches hosts that start
  prefetching, and the widget-types guide and the changeset say so.
- Tables and lists over 100 rows are virtualized, and a server can't know which rows are in
  view: the HTML has the table's header and row count, or the empty list, and the rows come
  with hydration. A test renders both at 150 rows without a DOM and without a warning.
- The KPI, list and table format numbers with the runtime's locale unless given one. When the
  server's and the browser's differ, a number changes format once at hydration, with no error.
  The docs tell a host that prefetches to pass the same `locale` on both sides. No code
  changed for it.
- With TanStack Query's default `staleTime` of 0 every tile fetches again the moment it goes
  live, with its data still on screen. tileloom doesn't set a `staleTime`: the client is the
  host's (decision 24). The docs set 60 seconds on the browser's client.

151. A query that failed on the server is never sent to the browser: no message and no error
     object. `prefetchQuery` doesn't throw and `dehydrate` skips failed queries by default, so
     this takes no host code. The tile says "Loading" in the HTML and the browser runs the
     query with its usual retries. A host that wants a server log uses
     `queryClient.fetchQuery(query).catch(log)`.

152. The work was split in two, and this half is the library: the entry point, the first-render
     change, tests, README, Storybook and the changeset. The examples don't use it yet. A
     `degit` copy of an example installs tileloom from npm, and 0.9.0 there has no
     `@tileloom/core/queries`, so an example that imported it would fail to build for everyone
     who copied it before the next release. The README section therefore doesn't point at the
     examples, and its two snippets are generic files in `apps/playground/src/examples` that
     the playground's typecheck compiles and `pnpm check:readme` compares, as it does the
     quickstart. Planned for the examples, once that release is on npm, and built in decisions
     183 to 187, when the README section gained its pointer to them:

- `examples/next` hands over `dehydrate(queryClient)` from the server component and calls
  `hydrate` in the client component, the pattern TanStack Query's own Next.js guide teaches.
- `examples/tanstack-start` returns key and data pairs from its server function and calls
  `setQueryData`. The designer's prototype found that Start's server-function types refuse
  `DehydratedState`: `tsc` reports `TS2345`, "Type may not be serializable", from its
  `unknown` fields. `{ queryKey: JsonValue[]; data: ShapedResult }[]` type-checks and works.
- Each example gets `@tanstack/react-query` as a direct dependency, with an exact version
  inside `@tileloom/react`'s range, as decision 102 asks. `scripts/examples/test.mjs` is to
  fail on a second installed copy.
- The smoke test is to know which examples prefetch by name, a set passed from `test.mjs`,
  and not detect it from the HTML. Otherwise a broken prefetch would pass as "an example that
  doesn't prefetch".

153. Every built `.js` and `.cjs` file ends with one `//# sourceMappingURL` comment. All 35 of
     them, entries and chunks in core, react and widgets, used to end with two identical ones.
     The cause is tsup 9.0.0 with `treeshake: true`: its tree-shaking plugin bundles each chunk
     again with Rollup, Rollup ends the code with the comment, and tsup then adds its own.
     `scripts/add-use-client.mjs` was not the cause: core never runs it and had the duplicate
     in all 8 files. Nothing broke, since both lines named the same map, but a tool that
     rewrites or strips the comment may handle only one of them.
     `scripts/dedupe-source-map-comment.mjs` runs right after tsup in each package's `build`
     and keeps the last comment, which is tsup's, so a file ends as it would without
     `treeshake`. It reads only the comment lines that end a file, so a line that looks like
     the comment inside a string is left alone, and it stops without writing if two of the
     ending comments name different maps. The `.map` files are not touched. The script reads
     `.js`, `.cjs` and `.mjs` files in `dist/` and its subfolders. `tests/build-output.test.ts`
     reads every `.js` and `.cjs` there, since no package builds an `.mjs`, and fails unless
     the file has one comment, on its last line, naming a map that exists. The test counts
     comment lines in the whole file, not only the ones that end it. A built file with such a
     line inside a string would fail the test although the script is right to leave it. That
     is on purpose: a tool that looks for the comment with a pattern could take the string for
     it, so the line has to go from the source, and the test stays a plain count that doesn't
     repeat the script's parsing. No built file has such a line today. When a tsup build
     writes one comment the script prints that it found no duplicates, and it can then be
     deleted. `tsup --watch` still writes two; that output is not published. Rejected:

- Fixing it in `add-use-client.mjs`. It only touches react's and widgets' entry files, and core
  must never run a script that adds `'use client'` (decision 88).
- `treeshake: false`. It changes the emitted code and its size under tight budgets, and
  reopens decision 99.
- A `renderChunk` plugin in `tsup.config.ts`. User plugins run before the tree-shaking plugin,
  when Rollup's comment doesn't exist yet.
- A `buildEnd` plugin that rewrites the written files. It would cover `--watch`, but needs the
  same code in three configs, and the repo's pattern for a step after the build is a script
  with a fixture test.
- `pnpm patch` on tsup to pass `sourcemap: 'hidden'` to Rollup. It fixes the cause, but it is
  a patched dependency to check again on every tsup upgrade.
- Upgrading tsup: 9.0.0 is the newest version.
- `sourcemap: false` or inline maps, which change what is published.

## Host input components for generated forms

Decided on 2026-12-12, while building decision 42.

154. The prop is `<Dashboard inputComponents>`. `inputs` was taken twice: a widget type's data
     slots and a form tile's saved `inputs`. It is one flat map. For each field tileloom looks
     up the field's format, then its kind (`text`, `number`, `boolean`, `select`), then falls
     back to its own `FieldInput`. Only the map's own keys count (`Object.hasOwn`), so a format
     called `constructor` finds nothing, and a value that is not a function or an object is
     skipped as if the key were absent. A bound input in a form tile is shown as read-only
     text, so it uses the `text` component with `readOnly` whatever its format. There are no
     per-action or per-field overrides: one map per dashboard, like `labels` (decision 74).
155. A format comes from the schema and from nowhere else. `FormField` in
     `@tileloom/core/forms` gained an optional `format`. `describeFields` fills it from the
     schema's `format` metadata when that is a string, on any field kind, and otherwise from a
     string schema's own format: `z.email()` carries it on the schema and `z.string().email()`
     in a check. Zod files `regex`, `lowercase`, `uppercase`, `includes`, `starts_with` and
     `ends_with` under the same check name; they describe the text, not the input to show, and
     are skipped. Dashboard JSON has no say in this, so a saved dashboard can't choose a
     component.
156. Components get typed values and the form keeps strings. `form-values.ts` stores every
     value as the string a native input shows, and that did not change. `HostField` converts
     on the way in and out: a number or `null`, a boolean, one of `field.choices` or `null`.
     A value of the wrong type is dropped and the field keeps what it had, which matters most
     when a component passes the DOM event to `onChange`: without the check a text field would
     store `[object Object]`. A blank string means "no value" everywhere in the form, so a
     select choice that is blank reads as nothing chosen, as it does in the built-in select.
     Nothing a component sends skips validation: the field's own check runs, then the action's
     `inputSchema` in `runAction` or the widget's schemas in the wizard.
157. A component gets no ref, no error text and no label. tileloom reaches the control by the
     `id` in `controlProps`. A field with an error marks its frame with `data-tl-invalid`, and
     the form tile focuses the first match of `[aria-invalid="true"], [data-tl-invalid]` in
     document order, so built-in and host fields are found in one pass. When the element with
     the id can't take focus (a radio group) or the id wasn't forwarded, the first focusable
     element in the frame is used. A label click does the same. Enter in the form tile now
     submits only when the key press wasn't `defaultPrevented`, its target is inside the tile
     (React hands a tile the key presses of a portaled popup) and the target doesn't have
     `aria-expanded="true"`. The wizard has no focus-on-error step to adapt: Next validates and
     leaves focus where it is, as before.
158. The frame for a host component is its own file, `HostField-*.js`, requested the first time
     a field resolves to a host component. The reason is the initial-load budget, which was at
     14.47 kB of 14.5 kB. That entry counts `index.js` and every `chunk-*.js`, and `FieldInput`
     sits in one of those (decision 80), so the frame could not go into `FieldInput.tsx`. Its
     markup is copied instead, and a test compares the two frames. `HostField.tsx` imports no
     tileloom module, only types. An import of `FieldInput`, `isDev` or the dashboard context
     made the bundler split those modules out of the chunks they share today, into new
     `chunk-*` files that the budget counts: the initial load measured 14.68 kB that way. So
     the built-in input for the fallback and the map arrive as props, and the five lines of
     `isDev` are repeated. A build test fails if the file imports anything but React. The form
     tile loads it with `lazy`, under the tile's existing Suspense boundary, so a viewer sees
     "Loading" and then the finished form. If that download fails, the tile shows the built-in
     inputs and is not retried until the page reloads; without this the failed import took
     the whole dashboard down. The wizard loads the file with a plain `import()` when it
     opens with a map. `lazy` with a `Suspense` around each field was tried first. In Chromium
     the fields were then missing from the open dialog for about 300 ms after step 2 appeared,
     although the file had already been downloaded. A wizard field keeps the input it first
     showed. Fields first appear on step 2, so the file has usually arrived by then. On a slow
     connection the fields already on screen stay built-in and later ones are the host's,
     because replacing an input while someone types in it drops focus inside a modal dialog.
     If the download fails, every field stays built-in. The wizard asks for the file again the
     next time it opens.
     To make room in the initial load, two functions with a single caller moved out of the
     `chunk-*` files into the lazy file that calls them: `rawValue` from `form-values.ts` to
     `wizard/raw-value.ts` (wizard chunk), and `invalidateDataSources` from `query-keys.ts`
     into `FormTile.tsx`. Nothing behaves differently, and a build test keeps both out of the
     shared files. `inputComponents` is an ordinary field of `DashboardContextValue`.
     Measured: initial load 14.34 kB of 14.5 kB (14,339 B; it was 14,466 B before this
     feature), wizard chunk 7.10 kB of 8 kB, form tile chunk 3.65 kB of 4 kB,
     `@tileloom/core/forms` 1.08 kB of 2 kB, and the new chunk 1.94 kB under a new 2 kB
     budget. The design asked for 1.5 kB for the new chunk. It does not fit: the entry
     measures the unminified file, and with every developer message deleted the file is still
     1.71 kB, so the messages stay and the budget is 2 kB.
     The initial-load figure moves between builds of the same code. Chunk names contain a
     content hash and appear in the imports of other files, and Brotli's output for a file
     changes by up to about 40 B with the names in it. Eighteen builds with re-rolled names
     measured 14,319 B to 14,367 B, so the budget has about 130 B to spare in the worst
     one. Before the two functions moved, the same re-rolls gave 14,470 B to 14,519 B, and an
     unrelated edit to `dashboard-context.ts` or `lib/utils.ts` could fail the check.
159. A component that throws while rendering costs one field, not the form. An error boundary
     around the frame shows `FieldInput` with the same value, since the value lives in the
     form and not in the component, and tries again when a different component is passed. In
     development the console names the field, and also reports a map value that is not a
     component (an element, `<MyInput />`, is the usual one), a key that looks like a mistyped
     field type (`string`, `checkbox`, `bool`, `enum`, `int`, `integer`), and an `onChange`
     value of the wrong type. Each message is printed once per map object. They come from
     `HostField`, so they only appear once some key matched a field; a general "unused key"
     warning is not possible with open-ended format names.
160. Left out on purpose. The filter bar, the Edit filters dialog, the dashboard settings
     dialog and the wizard's own pickers (data source, action, "Where X comes from", the
     widget type radios) keep the built-in inputs: decision 42 names generated forms, the
     filter bar's draft and date-range logic is tied to native inputs, and the Edit filters
     chunk has about 40 B of budget left. The built-in input ignored formats at first, because
     `type="email"` there would add bytes to the counted shared chunk; it follows `email`, `url`
     and `date` since decision 201. `InputProps` without a type argument
     is the union of the four field types, and TypeScript does not narrow `value` from
     `props.field.kind`, a nested property. A component written for several types has to cast
     its props; a top-level `kind` prop would fix that and can be added later without breaking
     anything (done in decision 192).

## Performance at 10 million rows

Decided on 2026-12-12, after a benchmark on an M4 Pro with production builds in headless
Chromium. A KPI over 10 million rows painted in 55 ms because its data source summed them. A
table of 10 million rows froze the page for 2.1 s, used 3.7 GB and took 13 s to sort. A line
chart froze for 8 s at 1 million points and crashed the tab at 10 million. Outside the browser,
tileloom's own data path added nothing in production, but the development-only result check
took 5 s and TanStack Query's structural sharing took 2 s on each refetch of the same 10 million
rows. The lesson is that big data has to be reduced before it reaches the main thread.

161. A widget asks for what it shows, and the data source answers if it can. The table asks for
     a window of rows with a sort, a chart for about as many points as it has pixels, a KPI for
     an aggregate. A data source declares which requests it answers; SQL and most APIs answer
     on the server. When a source can't, tileloom does the work in a Web Worker, so the page
     never freezes. Data sources that ignore requests keep working.
162. Data sources may return a table as columns of typed arrays instead of row objects. Rows stay
     the default because they are the easiest to write. Columns are moved to the worker without
     a copy. No Arrow dependency.
163. Less setup: the app's TanStack Query `queryOptions` and its framework's server functions can
     be turned into data sources, and a data source's result shape and column types can be
     inferred from what it returns. Declaring them still overrides the guess.
164. Performance is a CI gate, like the size budgets. A headless browser test renders each
     widget with 10 million rows from the built packages and fails when the main thread is
     blocked for more than 100 ms at once, the first paint takes more than 500 ms, or the page
     uses more than 500 MB. Changing a limit needs the owner's approval.
165. Line charts are thinned with Largest-Triangle-Three-Buckets to at most 1,000 points per
     line before ECharts and the screen-reader table see them. A bucket with a gap in it keeps
     the gap. This was the first fix because the chart was the one that crashed; the thinning
     moves to the worker with decision 161.
166. Large results skip work that only pays off for small ones: the development check looks at
     a sample of rows past a size, and structural sharing is off for them.
167. This is built in the owner's session, in this order: 165, 166, the gate (164), then 161,
     162 and 163. The app-level state list (decisions 111 to 122) waits behind it.

## What the initial-load budget counts

Decided on 2026-12-12.

168. The `@tileloom/react initial load` entry counts what a view-only dashboard without a form
     tile downloads: `index.js` and every file it reaches through static imports. Files behind
     `import()` are not followed. It used to sum `index.js` and every `chunk-*.js`, which
     included the 1,207 B chunk with `FieldInput` and the value helpers. Only the wizard, the
     form tile and the Edit filters dialog import that chunk (decision 80 named the first two).
     `.size-limit.json` became `.size-limit.mjs`, and `scripts/react-load-files.mjs` reads the
     list from the built files, so a new chunk name needs no edit. If a built file names
     another in a form the script doesn't know, the check stops with "Can't tell what a
     view-only dashboard downloads" instead of leaving the file out.
     The chunk that dropped out has its own entry, "shared lazy chunks": every `chunk-*.js`
     outside the initial load. A build test fails if a file of the ES module build is counted
     by no entry.
     Limits: the old entry measured 14,339 B of the 14.5 kB the owner set (decision 99), 161 B
     to spare. The new entries measure 13,132 B of 13.25 kB and 1,207 B of 1.25 kB. The limits
     add up to the same 14,500 B, so nothing got more room; the initial load's own headroom
     went from 161 B to 118 B. The owner can choose another split or another number.
     The figures still move when a chunk's name changes, because the files are measured as
     shipped and a name is part of the files that import it. Over 4,000 re-rolled names the
     initial load measured 13,097 B to 13,180 B and the shared chunk 1,183 B to 1,225 B, so a
     name change alone fails neither. Measuring copies with fixed names would give a steady
     figure for files that are not shipped, about 50 B lower, and was left out. The CJS build
     is one file and is not part of this figure. Nothing in the published packages changed.

## The app layer: whole apps as a readable spec

Decided on 2026-12-12. The goal: building a data-heavy app such as a CRM (many pages, shared
state, records, forms, millions of rows) should take a short spec that a person can read in one
sitting, plus small typed functions, instead of the long generated code that is now hard to
review. Three surveys came first. App builders (Retool, Appsmith, ToolJet, Budibase, Refine,
React Admin, Lowdefy, Grafana Scenes, Evidence, Observable, Streamlit, Reflex, Plasmic, Puck,
Builder.io) showed that a resource is the unit that removes the most code, that shared state
belongs in the URL by default, and that formats nobody can read or type-check trap their users.
UI formats made for AI (Vercel's json-render, Google's A2UI, MCP Apps, the OpenAI Apps SDK,
CopilotKit, Tambo, Thesys C1, Adaptive Cards) all use a typed catalog that a model fills in as
data, and none of them handles many pages with shared state, real data at scale, or reviewing a
change. Data layers (TanStack DB, Zero, Electric, Convex, Wasp, React Router, statecharts, Cube,
Malloy, Mosaic, DuckDB) showed that consistency comes from declaring records, reads and writes
once, and that large data stays at its source. These decisions take the gaps.

169. tileloom stays a layer inside the app's own framework. Its pages mount in the host's router
     through small adapters (Next.js, TanStack Start, React Router, Vite). The host keeps the
     server, sign-in and deploys, and an app can adopt it one page at a time.
170. The app spec is a TypeScript object literal passed to `defineApp`, type-checked against the
     registered code, holding only values that serialize to JSON. The same document can be
     stored, sent and edited at runtime, as dashboards are. Code is referenced by name, never
     written inline, and nothing in a spec is run as code (as with dashboards).
171. The building blocks are entities and pages. An entity (contact, deal) gives a list, a
     detail and an edit page and their nav entries, each replaceable. Any page can instead be
     laid out from blocks; dashboard tiles become one kind of block.
172. One format for everyone. The app spec lives in git, written by developers and AI and
     reviewed in pull requests. Pages the spec marks as editable can be customized by end users
     in the app and saved through the storage adapter (decision 112), in the same format.
173. State is declared in the spec, each value with a scope: `app` (kept across pages) or `page`
     (reset on leaving), and whether it lives in the URL. Host values (the user, the tenant)
     stay in `$ctx` and never go in the URL. The spec is the one place that lists shared state.
174. Consistency by entity. An action declares the entities it changes, inferred where it can be,
     and tileloom refetches every query on them, with optimistic updates. It is built on TanStack
     Query and works with any backend. TanStack DB and sync engines (Electric, Zero, Convex) can
     come later as adapters.
175. An entity's data source implements `list`, `get`, `create`, `update` and `remove`. `list`
     receives a typed query plan (filter, sort, page or cursor, group, measures, bins) and the
     source declares which parts it answers; tileloom does the rest in a worker for data that
     fits there, and says so plainly for data that doesn't. The query plan is decision 161's
     widget request. Today's data sources keep working for blocks.
176. The AI side ships as a machine-readable catalog of every registered entity, block, action and
     state value, with a generated prompt, and as an MCP server (`@tileloom/mcp`) that reads the
     catalog, validates a spec, previews pages and runs migrations.
177. The app layer is a new package, `@tileloom/app`. `@tileloom/react` stays the dashboard
     renderer it uses, so dashboard-only users and their size budgets are unaffected.
178. When the spec can't say something (a Kanban board, a bespoke detail view), a React
     component is registered as a block or a page with a zod props schema and referenced by
     name. Custom code stays small, typed and named, and the rest of the app stays spec.
179. The first proof is `examples/crm` on TanStack Start: contacts, companies, deals, a pipeline
     dashboard, an activity log, over a million seeded rows and two roles. The API is designed
     against it and shown working end to end.
180. Decisions 111 to 122 fold into `@tileloom/app`: `createTileloom` becomes `defineApp`, and the
     provider, storage adapter, `useDashboard`, `useDashboards` and URL state belong there. The
     performance list (decisions 161 to 167) carries on, because the CRM's data needs it.
181. Left for later: compiling a spec to plain React files (the surveys found ejecting is where
     these tools fail), a semantic diff for pull requests, and a public benchmark of building a
     CRM through the spec against writing React.
182. Like the other owner lists, this is built in the owner's session. The scheduled pipeline
     keeps to the rest of the roadmap.

## Fetching widget data on the server, in the examples

Decided on 2026-12-12, for the second half of decision 152. 0.10.0 is on npm with
`@tileloom/core/queries`, so a copy of an example can install it. No published package changed.

183. `examples/next` and `examples/tanstack-start` fetch the tiles' data on the server. Each has
     a `server/data-sources.ts`, the same file in both: a function that takes the session's
     user and returns the three data sources, built with `defineDataSource` from
     `@tileloom/core`. Each source calls the function in `shared/handlers.ts` that its route
     calls, so the store check and the filter validation run as they do for a browser request.
     A status other than 200 is thrown, and that tile loads in the browser. Rejected:

- HTTP from the server to itself. It costs a round trip, and a real app would have to forward
  the user's cookies.
- Importing `client/data-sources.ts`. It imports `@tileloom/react`, a client module that a
  server file can't call.
- A transport factory shared by the client and server files. It would end the byte-identical
  `client/` files and change the vite and react-router examples for nothing they use.

So the mapping from an endpoint's answer to a result, about 25 lines, is written twice, and
both READMEs say the two files must agree. Next.js needs no `server-only` package: a client
import of the file fails the build on `node:fs`, through `shared/dashboard-store.ts`.

184. `shared/sales.ts` keeps its map of logged sales on `globalThis`. Next.js gives a page and
     its route handlers a copy each of the module, in `next start` and in `next dev`. The
     designer measured it before the change: after a sale posted to
     `/api/stores/harbor/sales`, the revenue route answered 17,025.75 and the server-rendered
     page still said $16,993.75. With prefetching, a reload after logging a sale would have
     lost the sale for a minute. TanStack Start builds one server bundle and never had the
     problem. The file changes in all four examples, because `shared/` is one folder copied
     four times (decision 101).
185. Next.js sends `dehydrate(queryClient)` as a prop and calls `hydrate`, as decision 152
     planned. TanStack Start returns `{ queryKey, data }` pairs from `loadPage` and calls
     `setQueryData`, because a server function's types refuse `DehydratedState` (decision 152).
     The key is copied as `[...queryKey] as JsonValue[]`: `dashboardQueries` already leaves out
     a key that JSON can't hold (decision 148). Both browsers' clients set `staleTime: 60_000`,
     and both servers make a `QueryClient` per request. The Start example sets
     `Cache-Control: private, no-store` in two places, because the user's numbers now leave
     the server two ways: the route sets it on the page, and `loadPage` sets it with
     `setResponseHeader` on its own response, `GET /_serverFn/<id>`, which the browser asks
     for on a later navigation and whose address is the same for every user. Start sent no
     such header on either; Next.js already sends `private, no-cache, no-store` for a dynamic
     page.
186. The smoke test has four new checks. The first three run only for the examples named in
     `PREFETCHING` in `scripts/examples/test.mjs`. The set is written there and not read from
     the page, so a prefetch that breaks fails the test.

- In every pass, the page is first opened with scripts off. Revenue must show money, Top
  products must list a product, the chart tile must not say Loading, none of the three may be
  `aria-busy`, and the page must send no request to `/api/`. With scripts off nothing can
  fetch, so what is shown came from the server.
- The scripted page must send no request whose path starts with `/api/` on the first load in
  each pass, nor after the reload that follows a save. A missing `staleTime` fails here.
  `/_serverFn/` and other fetches aren't counted: a framework may make its own, and `/api/` is
  what every example shares.
- In every pass, the page and every answer to a GET its scripts made (a `document`, `fetch` or
  `xhr` response) must have `private` or `no-store` in its `Cache-Control`. The test never
  navigates inside the page, so it doesn't see `loadPage`'s own response in the Start example:
  the test knows no framework's addresses, and finding that one would take code written for
  Start alone. That header was checked by hand with curl.
- For all four examples, Revenue after the save's reload must equal Revenue after the sale.
  That is the check for decision 184.

A pass for a query that fails on the server was left out: the library's tests cover decision
151, and the smoke test counts any 4xx as a problem. `tests/examples-install.test.ts` holds
the set to the examples: one that imports `@tileloom/core/queries` must be named, and one that
is named must import it.

187. After the install, `test.mjs` fails any example whose lockfile has `@tanstack/react-query`
     or `@tanstack/query-core` anywhere but the top level. With a second copy, the
     `QueryClient` the page makes comes from a different build of TanStack Query than the one
     `<Dashboard>` uses, and the browser downloads both (decision 9). A prefetching example
     must also list `@tanstack/react-query` in its own dependencies: the prototype built
     without it, on the copy `@tileloom/react` brings. The pin is exact (5.108.7), like an
     example's other direct dependencies (decision 102). The `@tileloom/*` range is
     `>=0.10.0 <1` in these two examples only; vite and react-router use nothing newer than
     0.9.0.

## After the app layer

Decided on 2026-12-13, once the app-layer list was done.

188. `useDashboard(selector)` (decision 117) waits until someone embeds a lone `<Dashboard>` and
     needs it. Its main use, guarding unsaved edits, is built into the app's dashboard pages, and
     blocking in-app navigation belongs in `@tileloom/app`, which owns the router. Building it
     now would move save, cancel and undo from the component into the store and add a provider
     to the view-only first load, which has 0.12 kB of its budget left.
189. `@tileloom/app` and `@tileloom/mcp` stay private for one more release cycle while the CRM
     uses them, then go out together as 0.11.0 in a regular release, with the owner's go-ahead
     to publish. After that the CRM moves to `examples/crm` and the four examples are rewritten
     on the app API, with a before and after (decision 122).
190. The CRM saves its pipeline through the storage contract over server functions. The
     revision is a hash of the saved text, so saving the same text again isn't a conflict;
     saves run one at a time in the server process, so the check and the write can't
     interleave. The smoke test saves a change from a second tab and checks that the first
     tab's save is refused with its edits kept.

## Host input components in the filter bar and the editing dialogs

Decided on 2026-12-13, as a follow-up to decision 160.

191. `inputComponents` now also draws the filter bar and the text and number boxes of the Edit
     filters and dashboard settings dialogs. There is no new prop, type or `labels` key, and a
     component written for form tiles works unchanged. The lookup is decision 154's.
     In the filter bar, `text`, `number` and `select` draw those filter types. A date range
     uses `date` for each end, with a `YYYY-MM-DD` string or `''`, and never falls back to
     `text`: a text box is worse than the native date picker. A dropdown's component gets the
     options' visible texts as `field.choices`, and tileloom maps the chosen text back to the
     option's value, so a host select shows "Europe" and not `eu`. A dropdown with two options
     that show the same text, or one with a blank text, keeps the built-in dropdown; the
     console names the first case in development, and also a date component that sends
     something other than a date. tileloom keeps the label, the error, the draft, the 400 ms
     pause, validation, Reset and the announcements. Enter applies a text box at once, except
     on a button, on a control with `aria-expanded="true"`, during an IME composition, when the
     key press was `defaultPrevented`, or when React hands it over from a portaled popup. A
     range has lost focus when, a moment after the component's `onBlur`, the active element is
     outside it. DOM `focusout` with `relatedTarget` would count a portaled date picker as
     leaving.
     The bar renders with the built-in inputs, also on the server and at hydration. With a map,
     `FilterBar` requests a new lazy file, `HostFilter-*.js`, after the first render. That file
     asks for `HostField-*.js` only when some filter has a component, so a map without one
     downloads nothing more. No field is replaced while focus is inside any `.tl-filters`
     element, and the drafts live in `FilterBar`, so nothing typed is lost. `HostFilter.tsx`
     imports only React and types, like `HostField.tsx` (decision 158), and a build test checks
     that. It waits for focus to leave by looking again every quarter second, which cost fewer
     bytes than listening for `focusout`. The wait for `HostField` stops when the bar unmounts.
     The first wait, before the adapter is in the bar, has no unmount to hear without bytes in
     the initial load (about 18 B). It ends at the next look once focus is outside every filter
     bar, which is at once when the bar that had focus is gone, and what it then runs does
     nothing. If a download fails the fields stay built-in, with no message. When the host
     takes the map away, the bar draws the built-in fields again, with their drafts. When the
     map comes back, so do the host's fields, at once, since the adapter has already loaded. The
     dialogs switch to the built-in inputs too, including one that is open.
     A component that throws costs its filter the host control. The filter shows its whole
     built-in field (both ends, for a range) with its value and draft, and a different
     component is tried again. If the control had focus, the built-in one takes it. Nothing
     remembers which field had focus: the stand-in that `HostField` renders for a failed
     component notes the focused element while it renders, when the control that threw is still
     on the page, and after the commit checks whether that element is gone. Focus that had left
     the field before the throw is left alone.
     In the dialogs, the wizard's `Field` moved to `wizard/Field.tsx` with `warm(map)`, which
     starts the `HostField` download. The dashboard keeps the wizard's module in state, calls
     `warm` once it has arrived, and passes `Field` to Edit filters through the internal
     dashboard context: a static import from that chunk would split off a new shared chunk.
     Label, Name, a text or number Default, the dashboard's Title, and the read-only Type and
     Name of a filter in use are the host's. A field keeps the input it first showed, also when
     the wizard's code arrives while Edit filters is open. The Type and Default dropdowns,
     Choices, the default dates and Auto-refresh stay built-in. The first four need fallbacks
     the Edit filters chunk has no room for, and Auto-refresh picks among tileloom's presets,
     like the wizard's pickers in decision 160.
     To make room in the initial load, the arrow-key table and the "Moved" and "Resized"
     announcements of keyboard nudging moved into `keyboard-layout.ts` as `nudgeByKey`, in the
     wizard's chunk. The move handle now passes the key and Shift. Keyboard nudging already
     waited for that chunk, so nothing a user sees changed.
     To fit the design's 2.25 kB for the new chunk, the adapter reuses the built-in field
     elements that `FilterBar` already made. With `cloneElement` it keeps a field's frame and
     width (and a range's group, label, error and separator) and swaps in the host's frame. It
     reads the value each built-in control shows, the draft or else the applied value, instead
     of working it out again. A comment in `FilterBar` names the shape the adapter relies on,
     the adapter's tests render every filter type through it, and `HostFilter.shape.test.tsx`
     checks that shape directly and says what changed. One handler serves both composition
     events. The module keeps the element a composition started in, since a page has one
     composition at a time, and that element only counts while it has focus. A control that
     unmounts or throws mid-composition never sends the end, and a plain flag would then leave
     Enter and the pause off for every filter bar. Text, number and dropdown share one element.
     The first version measured 2,471 B.
     Measured with brotli: initial load 13,155 B of 13.25 kB (13,132 B before), shared lazy
     chunks 1,215 B of 1.25 kB (1,207 B before), wizard chunk 7,326 B of 8 kB, form tile chunk
     3,651 B of 4 kB, host input chunk 1,941 B of 2 kB (the file is unchanged), Edit filters
     chunk 4,481 B of 4.5 kB (4,458 B before, so about 19 B are left), and the new host filter
     chunk 2,213 B under a new 2.25 kB entry, as the design proposed. It stays above 2 kB, so the
     design's fallback to a 2 kB entry doesn't apply. The shared lazy chunk's code didn't
     change. Its file imports `inputClass` and `cn` from an initial-load chunk whose content,
     and so whose hashed name, changed, and its own name changed with it. Those two names
     account for all 8 B (decision 168). No other budget changed.
     Left out, as in the design: an opt-out prop, a single range-picker component,
     `choiceLabels`, server rendering of host inputs, and a module-level cache for a remounted
     bar.
     Follow-up: both `useState` pins that keep the input a field first showed, in
     `wizard/Field.tsx` and in the Edit filters card, now have a test that fails without them.
     One opens Edit filters after the wizard's chunk has arrived and holds back the frame; the
     other holds back the wizard's chunk. The two load-count tests reset the module registry
     before each test, so they pass in any order.

## A `kind` prop for input components

Decided on 2026-12-13, as a follow-up to decision 160.

192. Each member of `InputProps<K>` now has `kind?: K`, the field's type, the same as
     `field.kind`. TypeScript doesn't narrow `value` and `onChange` from the nested
     `field.kind`, but it does from a top-level property, so a component written for several
     types names them (`InputProps<'text' | 'number'>`) and does `switch (props.kind)` with no
     cast. `InputValues`, `InputComponent` and `InputComponents` didn't change. The test
     fixture's `AnyInput` and the Storybook `HostBox`, which replaces `HostText` and
     `HostNumber`, use it. A text-or-number component under `boolean` is still a type error.
     It is set in one place, the props that `Frame` in `wizard/HostField.tsx` builds, as
     `kind: field.kind`. The form tile, the wizard, the editing dialogs and the filter bar all
     go through it, so no other code changed, and `HostField.tsx` still imports only React and
     types. A format component gets the type of the field the format sits on, never the format's
     name: `z.iso.date()` gives `'text'` and `z.number().meta({ format: 'rating' })` gives
     `'number'`. A bound value in a form tile is always `'text'`, because the form tile already
     builds a text field for it. In the filter bar a text filter is `'text'`, a number filter
     `'number'`, a dropdown `'select'`, and each end of a date range `'text'` with
     `format: 'date'`. In the Edit filters and dashboard settings dialogs the text boxes are
     `'text'` and a number Default is `'number'`. A fast-check property checks that `kind`
     equals `field.kind` for any field.
     `kind` is optional in the type so the change breaks nothing: components typed
     `InputProps<'text'>`, wrappers that spread the props, the old `field.kind` check with a
     cast, and props built by hand all still compile. The cost is that `undefined` stays in the
     union, so a `default: const x: never = props` exhaustiveness check doesn't work. The `case`
     branches narrow. Making `kind` required is left for the owner to decide later.
     A component that spreads the rest of its props onto a DOM element writes an inert
     `kind="text"` attribute, with no React warning. The README tells hosts to leave it out of
     a spread. The name stays `kind`.
     Measured with brotli, before and after: host input chunk 1,944 B to 1,951 B of 2 kB, the
     one line. Every other change comes from the new hashed name of `HostField-*.js` and of
     the files that import it (decision 168): initial load 13,117 B to 13,140 B of 13.25 kB
     (`index.js` differs from before only in four chunk names), wizard chunk 7,320 B to
     7,323 B of 8 kB, form tile chunk 3,655 B to 3,651 B of 4 kB, host filter chunk 2,213 B to
     2,214 B of 2.25 kB. The shared lazy chunks (1,200 B) and the Edit filters chunk (4,478 B)
     didn't change. No budget changed.
     Left out, as in the design: narrowing on `field.kind`, a top-level `format` prop, safer
     typing for `InputComponents[format]`, stripping or renaming `kind` before a DOM spread,
     and any change to values, conversion, warnings, focus, the filter bar adapter or the
     built-in inputs.

## Form tile loose ends

Decided on 2026-12-13, from the review of the form tile (decisions 76, 77 and 79).

193. Five small fixes to the form tile and the wizard. No prop, type, label key or export is
     added, and the dashboard JSON doesn't change. Every message reuses an existing label, so
     the initial load gains no copy.
     A run that ends while the dashboard is being edited still shows nothing (decision 79). When
     editing starts mid-run, the tile empties the live region so "Working…" isn't left there.
     It does this when editing starts, not when the run ends, so it can't cut off something
     said later. When the run ends, a success resets the form, because the write happened and
     the old values would invite a duplicate record. A refusal or an error keeps the values,
     so the viewer can submit again once editing ends.
     An `ActionError` with no message and no field messages shows and announces
     `labels.actionFailed`, the same text and placement as an unexpected error but without Try
     again. A refusal is deliberate, so running the same input again without `confirm` is the
     wrong offer. The submit button is the retry, and the copy already says so. An empty
     message, `{}` and field messages that are all empty or not strings all count as nothing to
     show.
     Form-level messages are deduplicated in first-seen order, and so are the messages of one
     field. A sentence is shown and said once, and `key={message}` stays unique. The list is
     replaced as a whole and never reordered, so there are no index keys.
     In the wizard, a saved `$ctx` binding to a key the picker doesn't offer (a dot path, a key
     the host passes but left out of `contextSchema`, or a schema key that no longer fits) gets
     one extra selected option, `labels.contextValue(name)`, and the usual muted sentence under
     the picker. `name` is the key's title when `contextSchema` has it, or else the saved key.
     The binding may well work at runtime, and if the key is missing the tile already says what
     it waits for, so unlike decision 63 it isn't marked as an error. It is written back as
     loaded, `default` included (decisions 16 and 62), and the extra option leaves the list once
     the author picks something else. A data param that the author turns back into a value set
     here gets its box and is checked on Next. A form input with nothing else to bind to has a
     picker only while the kept binding is selected.
     Once a field shows a client message, each change checks the field again through its blur
     validator (`api.validate('blur')`), because TanStack Form's change event doesn't run
     `onBlur` validators. A valid value clears the blur and submit errors at once, so the
     message goes while the viewer types and the button no longer moves up under the pointer
     between mousedown and click. After it clears, nothing new shows until the next blur or
     submit, so emptying a required field mid-edit doesn't flash "Required". This matches the
     server's field messages, which already clear on the first change. Reserving a line per
     field would waste about 22px per field and still break when a message wraps.
     `preventDefault` on the button's mousedown would stop the blur, so a host component that
     commits on blur could submit a stale value.
     One case is left: a value that is invalid but shows no message yet, then a click on the
     button. Blur adds the message, the button moves down and that click is lost. The viewer
     sees the same message submit would have shown, and the button keeps focus, so Enter or
     Space submits. What's missing is focus moving to the field and the "Fix 1 field"
     announcement. Fixing it needs blur to know where focus goes, which the input `onBlur`
     contract (`() => void`) doesn't carry.
     Measured with brotli, before and after: form tile chunk 3,651 B to 3,731 B of 4 kB, wizard
     chunk 7,323 B to 7,374 B of 8 kB, initial load 13,140 B to 13,139 B of 13.25 kB (only new
     chunk names, decision 168). The shared lazy chunks (1,200 B), host input (1,951 B), host
     filter (2,214 B) and Edit filters (4,478 B) chunks didn't change. No budget changed.
     Left out: showing or announcing the outcome of a run that ends while editing (it would
     reverse decision 79), keeping the extra option after the author switches away, a new label,
     Try again for an empty `ActionError`, trimming whitespace-only `ActionError` messages in
     core, and the same duplicate-key fix for the wizard's schema issue list.

## The page's element CSS

Decided on 2026-12-14, from the roadmap item about the Vite starter's `h2 {}` (decision 29).

194. tileloom's elements ignore the host's unlayered element rules. One rule outside any layer,
     `.tl-root :is([class^='tl:'], [class*=' tl:']):where(:not(.tl-root, .tl-link))` with
     `all: revert-layer`, rolls back every unlayered declaration on elements that have a `tl:`
     class, so they take tileloom's layered styles or the browser's. Its specificity is 0,2,0,
     so it beats `h2`, `button:hover`, `button:focus-visible`, `input[type=text]` and
     `.card h2`.
     Measured with the Vite starter's CSS: the title had gone from 18px to 24px with an 8px
     margin, the toolbar buttons from 34px to 44px, primary buttons were dark on dark, and
     focus showed two rings. All of these are back to the values without host CSS. The
     Tailwind v3 preflight no longer removes button borders.
     - Selecting by the `tl:` class leaves custom widgets and input components alone. A list
       of element types did not: it wiped a host `.btn` inside a custom widget, and it lost to
       `button:hover`.
     - A `tl:` class starts the class attribute or follows a space. The first version matched
       "tl:" anywhere (`[class*='tl:']`), so a host element in a custom widget with Tailwind's
       `rtl:text-right` lost its padding and background. `styles.test.ts` checks the selector
       against such classes, and the smoke test's host button carries one. The space form is
       also what reaches the tile frames, whose class react-grid-layout starts with its own
       `react-grid-item`.
     - Inherited values set on `.tl-root` or above still flow in, and so do `--tl-*` tokens
       (custom properties are outside `all`) and `dir`.
     - Two kinds of element are left out. A `.tl-root` inside another one (a dashboard on an
       `@tileloom/app` page) still takes the host's `.tl-root` rules, such as its
       `text-align`. And text links, which the app marks with an internal `tl-link` class,
       keep the host's link styles. The spec excluded every `a`, but in the CRM that gave the
       "New deal" button link the Vite starter's `#646cff` text on the primary background
       (4.1:1 in dark mode) and its link weight. Links drawn as buttons or menu items are now
       tileloom's like any other element.
     - Elements that had no `tl:` class got one that matches what they already had: the table
       widget's header row, body and spacer rows and cells, the app's table rows, body, sort
       arrow, page count, detail values and form footer, its navigation and menu items, the
       form tile's messages, and the dashboard's tile frames (`tl:min-w-0`) and the grid it
       draws before its width is measured (`tl:grid`), as a server sends it. The smoke tests list every element under `.tl-root` without
       one and fail on any but these: `option`, react-grid-layout's grid, SVG and ECharts
       drawings, hidden content (`[hidden]`, `tl:sr-only`) and the span in a status line.
       `Dashboard.server.test.tsx` checks the grid and tile frames in the server's HTML.
     - A host restyles tileloom's elements with `!important`, a selector above 0,2,0 such as
       `:root .tl-root h2` (measured 30px; `.tl-root h2` stays at 18px), or a layer declared
       after tileloom's. A host rule with an ID wins too; that is the known limit.
     - Rejected:
       - a reset in `base` (layered rules always lose)
       - fixed-value unlayered resets (they beat tileloom's own utilities)
       - unlayered utilities or `important`
       - `@import layer()` as the fix (order-dependent)
       - an opt-in file
       - `@scope` or Shadow DOM
     - Tested by `styles.test.ts` (one rule outside the layers, after them, reaching only
       elements with a `tl:` class) and by a step in
       `scripts/examples/smoke.mjs` and `apps/crm/smoke.mjs` that adds the starter's rules from
       `scripts/examples/vite-starter.css` and compares computed styles with and without them.
       jsdom has no cascade layers, so the check is in Chromium.
     - Measured with brotli, before and after: styles.css 4,054 B to 4,120 B of 12 kB, table
       widget 2,426 B to 2,434 B of 3 kB, `@tileloom/app/react` 8,420 B to 8,449 B of 8.5 kB,
       form tile chunk 3,731 B to 3,734 B of 4 kB. The initial load went from 13,139 B to
       13,127 B of 13.25 kB, from new chunk names (decision 168). No budget changed.
     - Left out: the invalid-dashboard notice's `div` and `code`, which keep the host's
       styles; giving the table sort button an explicit padding; `tl:outline-hidden` for focus
       in forced-colors mode; and react-grid-layout CSS a host imports itself, which still
       reaches the grid and the drop placeholder (the tile frames and resize handles have a
       `tl:` class).
     - Found in review, 2026-12-14. The app's navigation links lost the page's `a {}` rule
       with everything else and showed the browser's link style instead: blue and underlined,
       and hard to read on a dark page. They now have `tl:text-inherit tl:no-underline`, so
       they take the text color around them; hover, the current page's weight and the focus
       ring are as before. The CRM smoke compared two wrong looks, so it now also checks the
       nav links' color, underline and weight with the starter's CSS on. Outside edit mode,
       react-grid-layout still drew one resize handle per tile with no `tl:` class (it hides
       it only with its own CSS), so the dashboard now asks it for no handles there.
       `@tileloom/app/react` went from 8,449 B to 8,460 B of 8.5 kB, styles.css from 4,120 B
       to 4,127 B of 12 kB and the initial load from 13,127 B to 13,137 B of 13.25 kB.

## Right-to-left KPI cards and charts

Decided on 2026-12-14, from the roadmap item about the KPI change line reading "7.4%+ ↑" in a
right-to-left page.

195. The built-in widgets follow the page's `dir` with no option or prop. This works for `dir`
     on `<html>`, on a wrapper, or on a left-to-right island inside a right-to-left page.
     - Numbers keep their own direction. A leading `+` or `-` and a unit after a number have
       no strong direction, so in a right-to-left paragraph the bidi algorithm drew `7.4%+`,
       `1,200-` and `errors 42`. The KPI card now puts each formatted number in a `<bdi>`, a
       first-strong isolate: the value (a text value from the data too), the change amount, the
       previous value in `comparedTo` and the share and target in `ofTarget`. The paragraphs
       keep the page's direction, so the line still starts at the right, and the arrow, a flex
       item, stays at its start. The sr-only Up or Down stays outside the `<bdi>`.
     - The label functions are called with each number between U+E000 and U+E001, and the
       result is split on them. The pieces must be exactly the numbers passed in, each once,
       and the text without the marks must match a plain call. If not (a label that leaves out
       or repeats a number, or a number that contains a mark), the card shows the plain string.
       Either way the whole label is in a `<bdi>` of its own too. A `<bdi>` counts as a neutral
       in the text around it, so without the outer one `vs $55,210` took the paragraph's
       direction in a right-to-left page and drew as `$55,210 vs`, and `77% of $80,000` as
       `$80,000 of 77%`. The outer `<bdi>` takes its direction from the label's first letter,
       so English labels read left to right and Arabic ones (`$55,210 مقابل`) right to left.
       The text and accessible name are the same as before, character for character,
       and the label's output is only ever rendered as text. The rejected alternative, FSI and
       PDI characters around each number, would have put invisible characters into accessible
       names and copied text. `formatValue`, `formatRatio` and `changeFrom` are unchanged.
       Locale formats that need direction marks, such as `ar-EG` and `he-IL`, already have them
       from CLDR, and they draw the same inside the `<bdi>`.
     - Each `<bdi>` has the `tl:inline` class, its default display, so it counts as one of
       tileloom's elements for decision 194.
     - The chart's ECharts element has `dir="ltr"`. The SVG renderer writes
       `text-anchor="end"` and `"start"`, which follow the CSS direction they inherit, so in a
       right-to-left page the y-axis labels were drawn over the first points, legend names over
       their swatches and horizontal-bar categories behind the bars. ECharts 6.1 has no
       right-to-left mode. The screen-reader table next to it keeps the page's direction.
     - Text from the data that ECharts draws (series names in the legend and tooltip, category
       labels and the axis name) is wrapped in FSI and PDI (U+2068, U+2069), in every
       direction. Without it, `مبيعات Q1` read `Q1 مبيعات` in the left-to-right chart. A line
       chart's category x values are wrapped the same way as its axis data so the points still
       match. Formatted numbers and dates are not wrapped. The screen-reader table shows the
       data as it is.
     - The plot is not mirrored: time runs left to right and the y axis stays on the left.
       84% of 37 charts from Arabic news outlets start the x axis on the left (Alebri, VIS
       2024), Hebrew writes mathematics left to right, AG Charts leaves axis direction alone in
       right-to-left pages, and the dashboard grid already keeps its columns left to right
       (decisions 21 and 29). Material, Mozilla and Datawrapper do mirror time axes, so a
       `mirror` option could be added later, but not as a silent default.
     - The legend goes where reading starts: top right in a right-to-left page (`right: 11`,
       `align: 'right'`, swatch to the right of its name), top left otherwise. 11 is the grid's
       right margin (16) less the legend's own 5px padding, so the last name ends at the grid's
       right edge, where the plot ends. (A line chart with categories pulls its plot in by half
       the last x-axis label, about 16px in the story, and the legend stays at the grid's
       edge.) The items keep the series order from left to right, so the first series is the
       furthest from where reading starts. That is on purpose: the legend belongs to the
       left-to-right chart, its order matches the plot's colors and the tooltip, and only its
       place moves. `ChartTheme` gets
       an optional `rtl`, which `readChartTheme` reads from the chart element's parent. A theme
       without it gives the same legend as before, because `lineChartOption` and
       `barChartOption` are public and take a `ChartTheme`. A `dir` change on `<html>` or
       `<body>` redraws the chart, as a dark-mode switch does. A change on a wrapper closer to
       the chart shows the next time the option is rebuilt.
     - Tested in jsdom: the `<bdi>`s, the text for en-US, ar-EG and he-IL, labels that leave
       out or repeat a number, the legend with and without `rtl`, unchanged axes, the `dir`
       switch, and a server render with hydration in a right-to-left page. fast-check
       properties cover label output and numbers containing the marks (the text always equals
       the plain call, and only the given numbers are isolated), and any series names and
       categories (always isolated, points matching their categories, the table unchanged).
       Measured in Chromium on the new Right to left stories, by `scripts/examples/stories.mjs`,
       which `pnpm test:examples` runs after the examples on a Storybook build, so CI's
       examples job runs it on every push: sign and unit order (`+12.2%`, `-1,200`,
       `42 errors`), English labels in order (`vs $55,210`, `77% of $80,000`), each number
       after (left of) the Arabic word before it (`-1,290 مقابل`, `$80,000 من 77%`), the
       arrow right of the amount (left of it on the left-to-right Cards story), ar-EG and he-IL
       numbers drawn as their Intl string draws alone in a right-to-left paragraph, a wrapped
       change line with no number split and no card cut off at the bottom, y labels and
       horizontal-bar categories left of the plot, the chart element `dir="ltr"` and its table
       right to left, the legend ending within 1px of the grid's right edge with each swatch
       right of its name and no items overlapping, the legend moving there when `<html>` turns
       right to left, and `-500` on a Latin axis. Before the outer `<bdi>` and `right: 11` it
       failed on `$55,210 vs`; with only the outer `<bdi>`, on a legend 11px past the plot.
       The KPI story's narrow tiles are three rows high: at the minimum 2×2 a card with a label
       and a wrapped change line is cut off, in left-to-right pages too (a roadmap item now).
       Left-to-right KPI and bar screenshots are pixel-identical to before. The line chart's
       SVG is identical except for the invisible FSI and PDI. Its screenshots differ by about
       200 pixels between any two runs, before and after alike.
     - Measured with brotli, before and after: KPI 1,775 B to 1,943 B of 3 kB, line 3,603 B to
       3,689 B of 4 kB, bar 3,234 B to 3,317 B of 4 kB, styles.css 4,127 B to 4,134 B of 12 kB.
       No budget changed.
     - Left out: a mirrored plot, mirroring the dashboard grid, mirroring the tooltip, taking
       `locale` from `lang`, ECharts' English month names on time axes, the canvas renderer,
       and the table, list, wizard and filter bar in right-to-left pages. Also left out: the
       direction of user text inside custom widgets, and two chart problems that look the same
       in left-to-right pages. A horizontal bar chart's rotated axis name overlaps long
       category names, and at 3×3 the value-axis labels crowd together.

## What a dashboard downloads

Decided on 2026-12-14, from the roadmap item about the Vite app with one KPI tile.

196. The README says what is in a host app's first JavaScript file, and the line and bar charts
     download ECharts with `import()` when the first chart of their type draws.
     - Sizes are minified bytes from Vite 8.4.2's `build()`, gzip sizes as Vite reports them.
     - A Vite 8 app with one KPI tile builds to one file of 535,893 B (about 161 kB gzipped), over
       Vite's 500,000 B warning. Measured by making each group external: React, React DOM and
       the scheduler about 218 kB, Zod 4 classic for the built-in widgets' option schemas 92.3
       kB, react-grid-layout with react-draggable, react-resizable, fast-equals and prop-types
       90.3 kB, TanStack Query 35.9 kB, tailwind-merge 30.6 kB, `@tileloom/react` and
       `@tileloom/core` about 46 kB, and the KPI widget, Lucide icons (7.3 kB), TanStack Store
       (6.1 kB) and the rest about 23 kB. No ECharts. The README's What your app downloads has
       this table. That app is unchanged and still warns.
     - With a KPI tile and a line chart the first file was 1,063,551 B (about 340 kB gzipped),
       because `line.tsx` and `bar.tsx` registered ECharts at the top of the module and
       `EChart` imported `init` as a value. Now it is 544,921 B (about 165 kB gzipped), and
       ECharts is a file of 518,042 B (about 176 kB gzipped) that the chart asks for. Both files
       still warn. The dashboard frame, the KPI and the other tiles appear after about half the
       bytes, and the chart follows. Its download starts when its data arrives, so it runs
       next to the data request rather than in front of it.
     - `echarts-line.ts` and `echarts-bar.ts` import `init` and `use` from `echarts/core` with
       their chart, components and `SVGRenderer`, and export an `init(node)` that registers
       them and starts ECharts. `line.tsx` and `bar.tsx` keep only type imports from
       `echarts/*` and hold one promise each, `engine ??= import('./charts/echarts-line')`,
       which goes through the internal `ChartBody` to `EChart` as `load`. `EChart` calls it in
       an effect and keeps the result in state. That state is unset on the server and in the
       first render in the browser, so server HTML and hydration are the same as before: an
       empty plot area next to the screen-reader table. When the code arrives, `EChart` starts
       ECharts, observes its size and sets the current option. The option effect does nothing
       while there is no chart.
     - Not `React.lazy` with Suspense: a lazy component that suspends in `renderToString`
       caused a recoverable hydration error (decision 100). An effect leaves the server's HTML
       alone.
     - The promise is cached for the life of the page, so there is one download per chart
       type, and the remount before measuring (decision 150) gets the same promise. A rejected
       download stays rejected until the page reloads, as decision 158's host field does. The
       plot area of every chart of that type then shows a warning icon and "Couldn't show this
       chart. Reload the page to try again." in a `role="status"` block. The block is outside
       the `aria-hidden`, `dir="ltr"` chart element, so its text follows the page's direction.
       The table stays, nothing is thrown to the host and there is no unhandled rejection. The
       text is the new `chartFailed` label of `ChartLabels`, so of `LineLabels` and
       `BarLabels` too. No Try again: browsers differ on whether they fetch a failed `import()`
       again.
     - The registration is inside `init`, never at the top of the module. The package has
       `"sideEffects": false`, and in the earlier attempt Rolldown dropped a top-level `use()`
       whose result nothing read: the chart drew nothing and threw `ra[o] is not a
constructor`. The examples' smoke tests now wait for a chart drawing wider than 100px,
       which catches this in every example.
     - One file per chart type, not a shared ECharts file plus a small one per type: the earlier
       attempt measured a two-file split at 159.84 of the 160 kB budget, 3.4 kB gzipped more. A
       Vite 8 build of an app with both chart types shares the ECharts core anyway: one file of
       about 493 kB, plus 27 kB for the line chart and 22 kB for the bar chart.
     - Importing `@tileloom/widgets/line` or `/bar` no longer registers ECharts parts globally.
       A host that draws `lineChartOption` or `barChartOption` with its own `echarts/core`
       registers `LineChart` or `BarChart`, `GridComponent`, `LegendComponent`,
       `TooltipComponent` and `SVGRenderer` with `use()` itself. The changeset says so.
     - The CommonJS build stays one file per entry: tsup inlines the `import()`. The new ES
       module chunks are chunks, not entries, so they get no `'use client'` (decision 99).
     - The coordinator's choices: no spinner while ECharts downloads, because it doesn't fit
       the line chart's 4 kB own-code budget, and no budget is raised.
     - Measured with brotli by size-limit, before and after: line own code 3,689 B to 4,000 B
       of 4 kB, bar own code 3,317 B to 3,629 B of 4 kB, line with ECharts 151.8 kB to 152.17
       kB of 160 kB, bar with ECharts 149.72 kB to 150.17 kB of 160 kB. The `@tileloom/react`
       entries are unchanged. The line chart's own code is exactly at its budget, so the next
       change to it needs a trim first.
     - Tested: `EChart` with a `load` the test controls (nothing before it resolves, one
       instance under StrictMode, nothing after an unmount, the failure block and its default
       text, no unhandled rejection), a failed download for both chart types, hydration while
       the download is pending and the drawing after it, the built files (only the two chunks
       import ECharts, and only `line.js` and `bar.js` name them, inside `import()`), and two
       apps built with Vite's `build()` API against the built packages (`tests/host-bundle`):
       no ECharts for one KPI tile, and ECharts only in files behind `import()` with a line
       chart.
     - Left out:
       - View mode without react-grid-layout, which would save about 68 kB and take a KPI-only
         app to about 468 kB. The earlier attempt failed review three times on it: tiles
         remounted at the first Edit and lost form input and data, a scrolled list went blank,
         focus dropped to `<body>`, and view mode lost right to left once Lightning CSS
         rewrote `:dir()`. Its fixes left two budgets within 15 B of their limits. Done later
         the same day in decision 197.
       - zod/mini for the widgets' option schemas (about 92 kB, but it changes exported types:
         the owner's decision) and replacing tailwind-merge (31 kB). Both are on the roadmap.
         Done in decision 199 for tailwind-merge.
       - A spinner, preloading ECharts before the chart's data arrives (new API, or a download
         for apps that register charts but show none), splitting ECharts in two to get under
         500 kB, raising `chunkSizeWarningLimit`, and recommending Rolldown chunk settings,
         which change between versions.
       - The pre-measure grid's `:dir(rtl)` rule, which Lightning CSS rewrites into `:lang()`
         selectors. It was there before this change. Decision 197 removed it: the grid sets no
         direction at all now.

197. View mode never downloads react-grid-layout's drag and resize code. Decided on 2026-12-14,
     from the roadmap item about a view-only dashboard and the one about right-to-left tiles in
     a Vite 8 build, after an earlier attempt failed review three times (decision 196).
     - View mode always uses tileloom's own CSS grid, before and after the measurement.
       `src/EditGrid.tsx` holds react-grid-layout's `<Responsive>`, its drag and resize
       settings, the resize handle and the check that a drag or resize changed something. It
       is loaded with `import()` in the same effect as the wizard, the first time someone
       presses Edit. Like `HostField.tsx` (decision 158) it imports only `react`,
       `react/jsx-runtime` and `react-grid-layout`, so nothing of tileloom's moves into a
       `chunk-*` file of the initial load; a build test keeps it so. `Dashboard.tsx` keeps
       `useContainerWidth`, `getBreakpointFromWidth` and `verticalCompactor`, which tree-shake
       to about 23 kB in a host's bundle. react-draggable and react-resizable are gone from it.
     - The grid takes over only in edit mode, once its code is there. Code that arrives after
       Cancel is kept, and nothing moves until the next Edit, which then needs no download.
       After the first hand-over the grid stays for the page's life, in view mode too, with
       dragging off and no resize handles, as before. Handing back to the CSS grid after
       Cancel was left out.
     - The tiles are not mounted again at that hand-over. From the measurement on, each tile is
       drawn with `createPortal` into an element of its own (`div.tl:h-full`), made once per
       widget id. The CSS grid's cell takes it in through a ref, and react-grid-layout's cell
       through a layout effect in `EditGrid.tsx`, because react-grid-layout gives the cell a
       ref of its own. The portals sit after the grid in the dashboard's tree, so the grid
       around them can change without React seeing a new parent. The elements are inside the
       cells, so the tab order and what a screen reader reads follow the cells, in widget
       order. Server render and hydration are unchanged: before the measurement the tiles are
       drawn inside their cells, and the only remount is at the measurement, as before
       (decision 150).
       - react-grid-layout starts a drag from a React `mousedown` handler on the cell. A
         portal's events go to where the portal is rendered, so the cell listens to the
         browser's own `mousedown`, which bubbles up from the tile. react-draggable already
         listens to `touchstart` itself.
       - Moving an element out of a cell takes it out of the page for a moment. That takes
         focus away and sets every scroll position in it to 0 without a `scroll` event, so a
         virtualized list would keep its rows for the old position and show none. When
         `EditGrid` first renders, the CSS grid's cells still hold the elements, so it notes
         each scroll position and the focused element. Its container's ref, which React calls
         after the cells' layout effects (React 18 and 19), puts the positions back, which
         fires `scroll`, and focuses the same element with `preventScroll`. The positions are
         set as properties, not with `scrollTo`, which jsdom lacks, so a host's own tests that
         press Edit keep working.
       - What survives the first Edit, Cancel and Save: typed and unsent form input, host input
         components included (disabled while editing, values kept); a form run in progress,
         whose `invalidates` still runs; a widget's own state, such as a table's sort; TanStack
         Query observers, so nothing is fetched again even with a `staleTime` of 0; the
         ECharts instance; scroll positions; the focused element and its selection.
       - Known limits, in the widget-types guide and the changeset: an `<iframe>` in a custom
         widget loads again at the first hand-over, playing media pauses and CSS animations
         start over. They still happen at the measurement too, where the tile is mounted
         again, so on a page where someone edits they happen twice; before this decision only
         at the measurement. `moveBefore()`, which keeps them, can't be used after React has
         unmounted the old cell.
       - The element of a widget that was removed stays, empty, until the dashboard unmounts.
         An undo puts the widget back into it.
     - Right to left: the grid sets no direction. It has one column, and each tile is placed in
       it with a physical left margin, as react-grid-layout places it with a left offset:
       `margin-left: calc((100% + 12px) * var(--lg-x) / 12)` and
       `width: calc((100% + 12px) * var(--lg-w) / 12 - 12px)`, with `margin-right: auto`, and
       the same for each breakpoint's column count. The rows are `grid-row: var(--lg)`.
       `gridCells` writes `--lg: <y + 1>/span <h>`, `--lg-x: <x>` and `--lg-w: <w>` per
       breakpoint, from whole numbers that `loadDashboard` has checked; a fast-check property
       checks that only numbers go in and that x + w fits the columns. No `--tl-*` names
       (decision 29). Tiles inherit the page's direction, wherever it is set, and no build
       tool rewrites a `margin-left`. The earlier attempt kept `direction: ltr` on the grid
       and `:dir(rtl)` on the tiles; Lightning CSS, which Vite 8 minifies CSS with, turns
       `:dir(rtl)` into `:is(:lang(ae), :lang(ar), …)`, so `<html dir="rtl" lang="en">`, a
       page without `lang` and `dir` on a wrapper got left-to-right tiles. Checked in Chromium
       after Lightning CSS: right to left for those three, left to right for a left-to-right
       island in an Arabic page; positions match react-grid-layout's within 1px; no sideways
       scroll at 360, 700 and 1280px. This also covers Chrome 111 to 119, which have no
       `:dir()`. Mirroring the grid in a right-to-left page is still left out.
     - Focus in the toolbar: Edit and Cancel take each other's place, so pressing one left
       focus on `<body>`, and so did a Save that worked. Focus now goes to the button that
       took the pressed one's place, but only when it would otherwise be on `<body>`: never on
       mount, and never when the host moved focus elsewhere, for example with a mode switch
       of its own. It is done in the effect that already runs when the mode changes, which
       runs after the new button is in, with `preventScroll` so the host page doesn't scroll.
       Not on mount (in StrictMode too): the effect moves focus only when `mounted` is true in
       its render, and its first run, and StrictMode's second, have the first render's values,
       from before the measurement. The first version did it in the effect's cleanup, which
       React 18's StrictMode runs on mount, so Edit or Cancel took focus there. A ref holding
       the last mode would also have worked, but cost 20 B the initial load doesn't have.
     - While the code downloads the toolbar works and the tiles have no controls and no
       refresh button. There is no spinner and no `aria-busy` on the grid: the earlier attempt
       had one, and the designer took it out. If the download fails, the toolbar's message
       slot shows `editLayoutFailed` ("Couldn't load moving and resizing. Check your
       connection and try again.") as a `role="alert"`, and a Try again button (`retry`)
       described by it. The slot shows `saveFailed` first, then this, then
       `editFiltersFailed`, then Unsaved changes. Try again is hidden while `saveFailed`
       shows.
       - While Try again asks, the message goes and the button stays, `aria-disabled`, without
         `aria-describedby`, and pressing it does nothing, so focus stays on it. If it works
         and the button had focus, focus goes to the first tile's move handle. `EditGrid`
         sees the focused element was the button by its `aria-disabled`.
       - Leaving edit mode forgets a failure, and one that arrives after Cancel is ignored, so
         the next Edit asks again. Chromium fetches a failed `import()` again; Firefox and
         WebKit were not checked.
       - A widget added before the code arrives gets focus on its move handle once it does:
         the effect that focuses an added widget's handle waits while editing without the
         grid, instead of giving up after ten frames.
     - Sizes, Brotli, files as built: the initial load is 13,239 B of 13.25 kB (13.14 kB on
       main, 13,242 B on the earlier branch). To make room for the hand-over guard, the
       toolbar focus and the added widget's focus, the check that a drag changed something
       moved into the edit grid chunk. The new edit grid chunk budget is 1 kB, measured at
       908 B. No other budget changed. Vite 8.4.2 builds of the test apps: one KPI tile
       468,656 B (144 kB gzipped), no warning, with a grid file of 69,189 B (19 kB gzipped)
       that loads at the first Edit; a KPI tile and a line chart 477,606 B (147 kB gzipped).
     - Tested in jsdom: view mode never asks for the grid and has no `.react-grid-layout`; the
       same `<article>` elements, mounts and data requests before and after the hand-over;
       form input and a run in progress through Edit and Cancel; scroll positions put back
       with a `scroll` event; focus back on the same element; Try again; code that arrives
       after Cancel; the second Edit asks for nothing; no refresh button while editing; the
       toolbar focus rules, nothing focused on mount; the added widget's move handle; server
       rendering and hydration with `defaultMode="edit"`. Built files: the initial load names
       only the three helpers of react-grid-layout, and only `index.js` names `EditGrid-*.js`,
       inside `import()`. A Vite build of the KPI app: no react-draggable or react-resizable in
       its first load, each file under 500,000 B, and its CSS has no `:lang(` or `:dir(`. The
       examples' smoke test, Vite 8 production build included: tiles follow a right-to-left
       page set four ways, at the first paint and after the data, with scripts off too for the
       examples that send data with the page, in the places of the left-to-right page, and the
       page doesn't scroll sideways at 360px and 1280px; the first Edit downloads the drag
       code once, fetches no data, keeps typed text and a scrolled list's position and rows,
       moves no tile by more than 1px but for the toolbar, and Cancel leaves focus on Edit.
       Storybook has Right to left and Right to left, LTR island stories for the dashboard,
       measured the same way. `tests/ssr-smoke.mjs`, on React 18 and 19, checks that view mode
       keeps the CSS grid, that the first Edit keeps the focused button's element, and that
       nothing takes focus on mount in StrictMode, in view and edit mode.
     - The smoke test sets "`dir` on an element around it" on `<body>`, not on the parent of
       `.tl-root`: most examples render in the browser only, so that parent isn't in the HTML
       the test rewrites, and setting it from a script would come after the first paint the
       test checks. `<body>` is still an element around the dashboard that isn't `<html>`.

198. The scheduled pipeline may raise a size budget when the change is worth it. Decided by the
     owner on 2026-12-14, after confirming the 1 kB edit grid chunk budget (decision 197).
     Before this, any raise waited for the owner.
     - The pipeline (designer, engineer and reviewer) decides whether a raise is justified. It
       must bring clear value to people using or embedding tileloom: a feature, an
       accessibility or correctness fix, or a split that makes the first load smaller overall.
       Trimming comes first; a raise is never the way to skip it.
     - Performance must not get worse. A raise states the measured sizes before and after,
       says what a host app downloads on first load (the README's "What your app downloads"
       numbers), and keeps a KPI-only Vite app's first file under Vite's 500 kB warning. Code
       that only edit mode or an optional feature needs goes in a lazy chunk, not the initial
       load. Runtime performance (first paint, no long main-thread tasks) must hold too.
     - The reviewer treats each raise as a finding to judge: an unjustified raise, or one
       without measurements, is CHANGES REQUIRED. The commit message and this file record the
       new limit, the measurements and the reason.
     - Lowering or removing a budget entry, or loosening how size-limit measures, is still not
       allowed. A raise is only for the limit's number.

199. tileloom's `cn` joins classes and doesn't merge them. Decided on 2026-12-14, from the
     roadmap item about tailwind-merge.
     - tailwind-merge was 30.6 kB minified (9.3 kB gzipped) of a host app's first file. It is
       set up with the `tl` prefix, so a host's own copy never shares it, and it did one job:
       drop the earlier of two clashing `tl:` classes inside tileloom's own components.
     - `cn` is now `clsx`: it joins classes in order and drops falsy ones. When two classes set
       the same property, the one later in styles.css wins, whatever their order in the
       attribute. So no element may get two clashing classes; each call site picks one.
     - Six kinds of element got a clashing pair. For all but the first, the class that
       styles.css puts later was the one the merge kept, so nothing showed. Each now gets the
       classes the merge kept:
       - Read-only inputs: the bound inputs of a form tile and Choices set in code in Edit
         filters. The merge dropped `tl:bg-transparent` for `tl:bg-muted`. Without it,
         `bg-transparent` wins in styles.css and the grey fill of a read-only input goes, a
         visible change. A read-only input now gets `inputBase` (`inputClass` without its
         background) and `tl:bg-muted`, and any other gets `inputClass`. Not the `read-only:`
         variant: Chromium matches it on selects too.
       - Primary buttons (Save, Next, Add, a settings Save, an Edit filters Save and a form
         tile's submit): six copies of `cn(buttonClass, …)` whose own hover replaced the accent
         one. They now share `primaryButtonClass`, built from `buttonBase`, which is
         `buttonClass` without its two hover classes (`buttonHover`).
       - Reset filters while there's nothing to reset, and Add filter at 50 filters: the merge
         dropped the accent hover for `tl:hover:bg-transparent tl:hover:text-inherit`. They get
         one or the other. The transparent ones stay, so a host's `button:hover` rule can't
         show through (decision 194).
       - The Edit filters dialog's own buttons: Add filter and Cancel overrode the card size
         `tl:px-2.5 tl:py-1`. The dialog's `Button` takes `size` and `hover`, with those
         defaults.
       - The chosen widget type in the wizard gets `tl:border-foreground/60` instead of
         `tl:border-border`, not both.
       - A tile's Remove button keeps the accent fill and gets `tl:hover:text-destructive`
         instead of `tl:hover:text-accent-foreground`.
     - No merge of our own: a version that knows which classes clash is a small copy of
       tailwind-merge, and the initial load has no room for it.
     - `<Dashboard className>` still goes through `cn`. Plain host classes work as before. A
       host's `tl:` class that clashes with the root's is now kept next to it instead of
       replacing it; `tl:` classes from the host were never supported (decision 28). Whitespace
       in `className` is no longer tidied. `inputClass`, which hosts get through FilterBar's
       `inputProps`, keeps its exact text, and `buttonClass` its classes.
     - Kept so: `tailwind-merge` is a devDependency of `@tileloom/react`, used only by
       `no-clash.test.tsx`. It renders view mode, a bound and a busy form tile, filters with
       Reset unavailable, edit mode, the wizard with a type chosen, the settings and Edit
       filters with choices set in code and 50 filters, and checks that tailwind-merge would
       drop no class of any element. Run against the old call sites it finds all six.
       Tests for each call site check both branches. ESLint's `no-restricted-imports` stops an
       import of tailwind-merge in `packages/*/src` outside tests. A build test checks that no
       published package's built files import it and no `dependencies` or `peerDependencies`
       list it, and `tests/host-bundle.test.ts` that neither test app bundles it.
       `.size-limit.mjs` no longer leaves it out of the own-code entry, so bringing it back
       would add about 9 kB (Brotli) to that entry and take it over its 30 kB limit.
     - Room in the initial load. Leaving the merge out saved 52 B there, but `buttonBase`,
       `buttonHover`, `primaryButtonClass` and `inputBase` sit in the same shared chunk, so the
       initial load went from 13,239 B to 13,341 B, over its 13.25 kB limit. Over 100 random
       sets of chunk names it measured 13,301 B to 13,368 B, so no name change would have
       fitted. Main itself measures 13,227 B to 13,306 B over 300 such sets, over the limit for
       most of them. The fix is a file fewer: `form-widget.tsx` had a chunk
       of its own in the initial load (858 B before Brotli), only because the wizard imported
       `formWidget` to recognize the form tile by its component. That lazy component now lives
       in `dashboard-context.ts`, which the wizard imports anyway, and the wizard compares
       with it. `form-widget.tsx` is reached from `index.js` alone and is built into it. A
       renamed or respread form tile is still recognized, as before. `FieldInput` picks its
       class string without `cn`, so the shared lazy chunk doesn't import it.
     - Sizes, Vite 8.4.2, as built: a KPI-only app's first file went from 468,666 B (144 kB
       gzipped) to 438,084 B (135 kB gzipped); with a line chart, from 477,612 B to 447,028 B
       (138 kB gzipped). Brotli, files as built: initial load 13,239 B to 13,093 B, and 13,091 B
       to 13,151 B over 100 random sets of chunk names; shared lazy chunks 1,200 B to 1,210 B
       (1,203 B to 1,228 B over the same sets); own code 26,747 B to 26,748 B; wizard 7,371 B
       to 7,316 B; form tile 3,734 B to 3,705 B; edit filters 4,478 B to 4,484 B; styles.css
       unchanged at 4,180 B. No limit changed.
     - The old `utils.test.ts` was the only place that named `tl:hover:bg-muted`, and Tailwind
       reads test files, so styles.css had that rule because of it. The new test still names it
       and styles.css is unchanged. Dropping the rule is left for later.
     - Checked in Chromium against main's Storybook: computed background, color, border, padding,
       opacity, box shadow and cursor of every `tl:` element, and of every button and label
       while hovered, are the same in 14 states: a form tile with bound inputs, its default and
       rejected states, filters with Reset unavailable, edit mode, a focus ring, the wizard
       with an error and with a type chosen, its second step, the settings, Edit filters, right
       to left, and edit mode and filters at 360px.
     - Left out: a merge of our own or a switch for one; merging a host's `tl:` classes on the
       root; lowering any limit; the button classes of `@tileloom/app`, which have clashes of
       their own; removing the unused `class-variance-authority` dependency; any change to how
       things look.

## Host input components for the rest of Edit filters

Decided on 2026-12-14, from the roadmap item that decision 191 left open.

200. In Edit filters, the Type and Default dropdowns now use the host's `select` component and
     the default dates its `date` component. There is no new prop, type, `labels` key or format
     name, and a component written for form tiles or the filter bar works unchanged. This
     replaces decision 191's sentence that the Type and Default dropdowns and the default
     dates stay built-in. Choices and Auto-refresh still do.
     - Type, for a filter not in use, is a required `select` whose `field.choices` are the four
       type names from `labels.filterEditor` (`typeText`, `typeNumber`, `typeSelect`,
       `typeDateRange`), so they follow the host's translation. tileloom maps the text back to
       the type. A `null` from it is ignored, as the filter bar ignores one from a dropdown with
       a default, and so is the type already chosen: a host select may report a click on the
       option already shown (the tests' `Radios` and the story's `HostSelect` do), and a type
       change clears the default. Ignoring it costs 11 B. A filter in use keeps its read-only
       `text` Type.
     - Default, for a dropdown filter, is a `select` with `required: false`, the choices' texts
       (label, or else value) from the current Choices, and `defaultHelp` as its description.
       It gets no "No default" entry: per the README, a select that isn't required offers "no
       choice" by sending `null`, which clears the default. `noDefault` is used by the built-in
       dropdown only. Every Choices edit rebuilds `field.choices`.
     - While two choices show the same text or one shows none, Default keeps the built-in
       dropdown, as the filter bar does, and with no console message. So while an author types
       Choices, Default may switch between the host's control and the built-in one. The same
       goes for Type when a translation gives two types the same name.
     - Each date is `date` only, never `text` (as in decision 191), with `kind: 'text'`,
       `format: 'date'`, `required: false` and a `YYYY-MM-DD` string or `''`. "Default, to"
       carries `defaultHelp`. A date error shows under both ends, with `aria-invalid` from
       `controlProps`. A value that isn't a date is stored as sent, and Save refuses it with the
       existing message.
     - Choices stays a textarea. A host `text` component is a single line and would lose the
       newlines that separate the choices. A multi-line format or a row editor is a new item.
     - Wherever the host's component isn't used, the dialog shows its own control: when the map
       has no key for it, when the component throws (through `HostField`'s `fallback`), and
       when the card was mounted before the wizard's chunk handed the dialog its `Field`.
       `FieldInput` never stands in, since it has no "No default" entry and draws a date as a
       text box.
     - How: `wizard/Field.tsx` takes two internal props. `fallback` replaces `FieldInput` and
       makes the lookup use the format alone when the field has one. `values` gives the stored
       value behind each text of `field.choices`, and `byText` maps between them. The mapping
       is a copy of the one in `HostFilter.tsx` rather than a shared module, which would be a
       new counted `chunk-*` file, and `HostField.tsx` and `HostFilter.tsx` still import nothing
       from tileloom (decisions 158 and 191). `DashboardContextValue.Field` is now typed as
       that `Field`. In `EditFiltersDialog.tsx` one builder makes the Type select, the Default
       select and both dates, in place of two `select()` calls and a date map. The pins that
       keep a field's input while it is on screen are unchanged and tested for Type: a card
       added after a late download gets the host's controls, one already on screen doesn't.
     - Size. Trimmed first: the one builder, one field object for both kinds, and no check that
       the select's value is among its options (a controlled `<select>` shows its first option,
       "No default", for a value it doesn't have). The Edit filters chunk went from 4,484 B to
       4,612 B, over its 4.5 kB budget, so the budget goes to 4.75 kB under decision 198. The
       reason: with `inputComponents`, Edit filters no longer mixes the host's controls with
       tileloom's dropdowns and date inputs. The code is edit-only and sits in lazy chunks.
       Brotli, files as built, before and after: Edit filters chunk 4,484 B to 4,612 B (limit
       4.5 kB to 4.75 kB), wizard chunk 7,324 B to 7,470 B of 8 kB, own code 26,748 B to
       26,944 B of 30 kB. The initial load (13,117 B to 13,125 B), shared lazy chunks (1,213 B
       to 1,212 B) and form tile chunk (3,707 B to 3,701 B) moved only with chunk names
       (decision 168). The host input and host filter chunks are unchanged. A KPI-only Vite
       app's first file is 438,084 B before and after, and the README's "What your app
       downloads" numbers don't change. The stop rule (ship Type and Default only above
       4.75 kB) didn't apply.
     - Checked in Chromium on the "Host inputs in Edit filters" story, with the mouse and with
       the keyboard alone, at 1200px and at 360px with `dir="rtl"`: tab order, focus staying on
       Type after a type change, focus on the first invalid date after a failed Save, focus
       back on Edit filters after Save, no horizontal scroll and no console errors.
     - Left out, as in the design: a host input for Choices, Auto-refresh, focus restore after
       a later throw, developer warnings in this dialog, a configurable "No default" text, a
       single date error, a range picker component, an opt-out prop and `choiceLabels`. Also
       left out: after a failed Save, focus looks for `[aria-invalid]` only, not also for
       `[data-tl-invalid]` as the form tile does. A short version measured 67 B, about half
       of the 138 B left in the 4.75 kB budget, and the form tile's full lookup, which also
       copes with a control id on an element that can't take focus, costs more.

## The built-in input follows a field's format

Decided on 2026-12-15, from the roadmap item that decision 160 left open.

201. tileloom's own input gives a text field a native type for three formats: `email` gets
     `type="email"`, `url` gets `type="url"` and `date` gets `type="date"`. The formats come
     from the schema as before: `z.email()`, `z.string().email()`, `z.url()`, `z.httpUrl()`,
     `z.iso.date()`, or `.meta({ format })`. Only `FieldInput.tsx` changed. There is no new
     prop, type, `labels` key or dashboard JSON, and `form-values.ts` is unchanged.
     - Each of the three gives a value the schema accepts. Others stay `text`: a
       `datetime-local` input gives `2026-12-24T14:30`, which `z.iso.datetime()` refuses, and a
       `time` input gives `14:30`, which `z.iso.time({ precision: 0 })` refuses. `tel`, `color`,
       `password` and the rest are left out, and so are `inputMode`, `autocomplete`,
       `pattern`, `min` and `max`. A number field keeps `type="number"`, even with the format
       `date`.
     - Email and URL inputs get `dir="ltr"`, so an address reads the same in a right-to-left
       page. A date needs nothing: Chromium lays it out left to right already.
     - A date's value is `yyyy-mm-dd`, or `''` while it is empty or half typed, as a number
       input reads `''` for half-typed text. A stored value that isn't an ISO date shows as an
       empty box, and the schema's message covers it on submit. The browser trims an email and
       turns a Unicode domain into punycode. A URL is never shown as a link.
     - The flow is unchanged: fields are checked on blur and submit, and again on each change
       once they show a message (decision 193). Browser bubbles never show. The wizard, the
       settings dialog and Edit filters keep `<form noValidate>`, the form tile has no `<form>`,
       and nothing adds `required`, `pattern` or `reportValidity()`. One side effect: a bad
       email or URL now matches `:invalid`, so a host's global `input:invalid` rule can color
       it.
     - A bound value stays a read-only `text` input, since the form tile builds it without a
       format. A host component still wins, by format and then by type, and the built-in input
       that stands in for a component that throws gets the native type too. A date input is
       36px tall against 34px for the others, which is accepted. tileloom doesn't set
       `color-scheme`; the README tells a dark theme to set it so the date picker matches.
     - Size, under decision 198. The code is two attributes and a three-item array. Spreading
       the number-only attributes to save bytes measured 6 B more, so nothing else was trimmed.
       Brotli, files as built, before and after: shared lazy chunks 1,212 B to 1,258 B, over
       the 1.25 kB limit, so the limit goes to 1.3 kB. Over 100 random sets of chunk names
       (decision 168) the shared lazy chunks measured 1,201 B to 1,229 B before and 1,257 B to
       1,277 B after. The reason for the raise: forms get the right keyboard on phones, a date
       picker and left-to-right addresses without `inputComponents`, and the code only loads
       with the wizard, a form tile or Edit filters. The initial load (13,125 B to 13,116 B;
       13,090 B to 13,136 B and 13,085 B to 13,146 B over the same sets) and Edit filters
       (4,612 B to 4,611 B) moved only with chunk names, and the form tile chunk went from
       3,701 B to 3,719 B of 4 kB for the same reason. The wizard (7,470 B), host input and
       host filter chunks are unchanged, and own code went from 26,944 B to 26,978 B of 30 kB.
       A KPI-only Vite app's first file is 438,096 B before and after, and the README's "What
       your app downloads" numbers don't change. The initial load and shared lazy limits now
       add up to 14.55 kB, 50 B over decision 99's 14.5 kB, all of it in the lazy part.
     - Checked in Chromium 158 on the Formats and FormatsRtl stories at 1200px and 320px, with
       the keyboard alone and with the mouse: types and `dir`, Enter in Email submitting and
       focus landing on the first invalid field, the date typed in by keyboard and stored as
       `2026-12-24`, Tab moving from field to field and on to the button, a bad email and URL
       showing the schema's messages with no browser bubble, a reset after a successful run, no
       horizontal scroll and no errors from the page.
     - Left out, as in the design: `datetime`, `time`, `tel` and `e164`, `color`, `password`,
       `autocomplete` and `inputMode`, showing a stored date that isn't ISO as text, telling a
       half-typed date from an empty one, `min` and `max` dates, native types in the filter bar,
       Edit filters and the settings dialog, `color-scheme`, and changes to `HostField` or
       `InputProps`.

## The Vite example under `vite preview`

Decided on 2026-12-15, from the roadmap item found writing the Vite guide.

202. The examples' `api.ts` treats a 2xx answer that isn't JSON as an error. `vite preview` and
     static hosts answer every `/api/` address with `index.html`, a 200, and the old helper read
     that as an empty answer: the Vite example then showed tileloom's "This dashboard couldn't
     be loaded" instead of its own notice that the server isn't running.
     - `api` reads the body once as text, so every answer is still read to its end (decision
       110). A status outside 2xx throws `ApiError` as before, with the JSON body or
       `undefined`. A 204 resolves to `undefined`. Any other answer is parsed with
       `JSON.parse`, and text that isn't JSON throws `ApiError` with that status, no body and
       a message such as "The server answered 200 with text/html, not JSON." Parsing decides;
       the `Content-Type` only goes into the message.
     - `ApiError` takes an optional third argument, the message, and its doc comment now says
       a 2xx answer that isn't JSON is one too. Nothing else in the file is exported or renamed.
       `actions.ts` and `data-sources.ts` are unchanged: an action answered with HTML now fails
       with tileloom's `actionFailed` instead of reporting a sale that wasn't logged, and a data
       source answered with HTML says so in its tile, where it showed a crash text.
     - The Vite page logs the error with `console.error` when its first load fails, and its
       notice adds one sentence: "`vite preview` serves only the page, not the server." The
       README says the same under "Run it". The notice keeps its markup and `role="alert"`.
     - The four copies of `api.ts` stay identical, and now a test checks it
       (`tests/examples-api.test.ts`, which reverses decision 123's "nothing checks"). The same
       file tests the helper against real `Response`s, with a fast-check property that a 2xx
       body that isn't JSON always rejects and is always read.
     - The smoke test's manager pass, for a page that fetched `GET /api/dashboard` itself (only
       the Vite example today), answers `/api/session` and `/api/dashboard` with the page's own
       HTML, reloads, and expects the example's notice and not tileloom's. The one console
       error this makes is expected and taken out of the pass's problems; any other still
       fails it.
     - Left out: shape checks of a 2xx JSON answer, a separate error class, making
       `vite preview` serve the API (decision 107 keeps the API in the dev server and
       `npm start`), any change to tileloom's `invalidDashboard` text or to the servers, a
       `GET` answered with 204, a real `vite preview` run in the examples' test, and the other
       examples' READMEs.

203. The Vite example's Try again button keeps focus while it retries. Decided on 2026-12-15,
     from the roadmap item found in review. The button was inside the notice, so it unmounted
     when the retry started and focus fell to the page; if the retry failed, a keyboard user had
     to Tab back to it.
     - The button now sits after the notice, not inside the `role="alert"` paragraph, so the
       alert holds only the message. This also stops the button landing mid-sentence in
       right-to-left text.
     - While it retries, the button stays mounted with `aria-disabled="true"`, and presses do
       nothing. The `disabled` attribute isn't used because it drops focus. "Loading the
       dashboard…" shows above it as before. If the retry fails, the alert is mounted again and
       `aria-disabled` goes; focus never moved, so Enter retries at once.
     - When a retry works, the button goes, and if focus is then on `<body>` it moves to the
       page's `<h1>` (`tabIndex={-1}`, without scrolling). Never on the first load, and never
       when the user has moved focus elsewhere: the same rule as tileloom's toolbar.
     - In the example only `App.tsx` changed, with no new state or dependency. The copy is
       unchanged, and so are `api.ts`, the server, the CSS and the README.
     - The smoke test's `htmlAnswer` pass holds the routed answers until it has checked the
       retrying state, presses Try again with the keyboard, and checks focus while it retries,
       after a second failure, and on the heading after success. It takes out two expected
       console errors instead of one.
     - Left out: the same fix in the Next.js, TanStack Start and React Router examples (a new
       roadmap item); a spinner, a "Trying again…" label, `aria-busy` (it could silence the
       failure alert) and a minimum height; retrying on its own; styling for `aria-disabled`;
       focus on the first load; and focus in tileloom's own toolbar and tile Refresh.
