# WIP: smaller first JavaScript file (ROADMAP Next: "A new Vite app with one KPI tile ... 537 kB")

## Status

- 2026-12-14 09:xx UTC: design spec written (below). Engineer round 1 done (pnpm verify passes; examples smoke passes with CHROMIUM=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell). Deviations: no pending spinner (line own code 3,989/4,000 B); grid-cells.ts keeps plain react-grid-layout import; grid request in its own effect; smoke Edit step has no Cancel. Found: first-Edit remount also loses unsent form-tile input and refetches stale tiles (decision 197).
- Review rounds used: 3 of 3. FAILED; not merged. Start again from origin/main.

## Coordinator decisions on the spec

- Budgets are never raised. The designer's option (a) "raise line/bar own-code limits to 4.25 kB" is
  NOT allowed. If `@tileloom/widgets/line (own code)` doesn't fit in 4 kB, take option (b): drop the
  pending spinner (plot area stays blank while ECharts downloads, as the server HTML is today) and trim
  until it fits. The failure message (`chartFailed`) stays. Record the choice in the decision text.
- A new size-limit entry for the EditGrid chunk is fine (adding a budget, not weakening one).
- Prototype files the designer made live in the coordinator's scratchpad
  (/tmp/claude-0/-home-user-tileloom/c022c078-2e82-5da8-913e-373aafee888b/scratchpad/design: `repo/` is
  a patched copy, `smap.mjs` attributes bytes through source maps). They may be gone in a later run.

## Design spec

### 1. User problem

- End users wait for one large file before any tile appears. On a slow connection that is about 7 s for
  a KPI plus line chart dashboard (344 kB gzip), and the KPI tile waits for chart code it doesn't need.
- Developers following the Vite guide see Vite's "Some chunks are larger than 500 kB" warning on their
  first build, even with only a KPI tile. Nothing says what is in that file. `examples/*/README.md`
  wrongly blames "the charting library", and a KPI-only app contains none.

### 2. Measurements (Vite 8.4.2, React 19.3.1, packages packed from main; minified, gzip as Vite reports)

KPI-only 537 kB file: react-dom+react+scheduler 218 kB; zod 92 kB; react-grid-layout 46.1 +
react-draggable 28.0 + react-resizable 11.4 + fast-equals 3.4 + prop-types 0.7 = 89.6 kB; TanStack Query
36 kB; tailwind-merge 30.5 kB; @tileloom/react 29.8 kB; @tileloom/core 16 kB; lucide-react 7.6 kB; KPI
widget 4.5 kB; TanStack Store and rest ~7 kB; ECharts 0.
Why: Dashboard.tsx imports react-grid-layout's `Responsive` statically (view mode only uses it after
measurement to draw tiles where the CSS grid of decision 100 already puts them); `kpi.tsx` uses classic
zod which doesn't tree-shake. The widgets root import is already tree-shaken.
With a line chart: 1,064 kB / 343.8 kB; `line.tsx` registers ECharts at module top.

Before -> after (prototype, both parts):

- KPI only: 536.9/163.6 kB warns -> 468.1/~145.7 kB no warning; grid file 68.7/18.9 kB loads on first Edit.
- KPI + line: 1,064.4/343.8 warns -> main 476.6/~147 kB; `echarts-line-*.js` 518.1/176.0 kB loads when
  the first line chart draws (Vite still warns, naming only the ECharts file).
- examples/vite: 1,112.9/358.0 -> main 525.1/163.1 (list widget + TanStack Virtual, form tile, app zod),
  ECharts 518.1, grid 68.7.

### 3. Approach (no breaking change)

Part A: charts download ECharts on demand (`@tileloom/widgets`).

- `EChart` touches ECharts only inside effects, so server render and first client render are unchanged.
- One small module per chart, `charts/echarts-line.ts`, `charts/echarts-bar.ts`. Registration INSIDE
  the exported function:
  ```ts
  export const init = (node) => {
    use([LineChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);
    return initECharts(node, null, { renderer: 'svg' });
  };
  ```
- Trap: with `"sideEffects": false`, a module that registers at top level and re-exports `init` from
  `echarts/core` is dropped by Rolldown: the chart draws nothing and throws `ra[o] is not a constructor`.
- `line.tsx`/`bar.tsx` keep only `import type` from echarts. Each keeps one cached promise:
  `let engine; const load = () => (engine ??= import('./charts/echarts-line'))`, passed via `ChartBody`
  to `EChart`. Download once per chart type per page life; a failure stays cached until reload (like
  decision 158).
- `EChart` holds the loaded `init` in state (undefined on server and at hydration). Effect calls
  `load()`, guards unmount, inits when `init` arrives, then applies the option.
- Not React.lazy/Suspense (decision 100: renderToString with a suspended lazy causes a recoverable
  hydration error).
- One file per chart type (two-file split measured 159.84/160 kB and +3.4 kB gzip). CJS stays one file.

Part B: view mode never downloads the drag-and-resize grid (`@tileloom/react`).

- New `src/EditGrid.tsx` loaded with `import()`: `<Responsive>`, `DRAG`, `STATIC`, `NO_RESIZE`,
  `resizeHandle`. Like HostField (decision 158) it imports only `react`, `react/jsx-runtime`,
  `react-grid-layout`. Props: `editing`, `width`, `layouts`, `breakpoints`, `cols`, `rowHeight`,
  `onEdited`, `children`.
- Dashboard.tsx keeps `useContainerWidth`, `getBreakpointFromWidth`, `verticalCompactor` from
  react-grid-layout (they tree-shake; ~22 kB RGL left in main, react-draggable/resizable gone).
  `grid-cells.ts` can import from `react-grid-layout/core`.
- View mode stays on the CSS grid (`.tl-grid` with `gridCells`) after measurement; no hand-over to RGL,
  tiles never remount in view mode. Data-fetch timing (`live = mounted`) unchanged.
- Edit mode: first Edit requests EditGrid together with the wizard in the same effect. Tiles switch to
  RGL when it arrives; tile controls follow `editing && gridReady` instead of `editing && mounted`.
  After that the grid stays for the page's life, view mode too (as today). Later Edit/Cancel instant.
- `keepFocus` ref (decision 150) now does its job at the first Edit hand-over.
- Layout parity checked: x, width, height identical before/after hand-over at 1280/700 px LTR and
  420 px RTL; only y moves by the edit toolbar height.

### 4. Flows and copy

1. Fast network, KPI+line: frame sooner; both tiles show existing "Loading"; KPI shows number; chart tile
   shows small icon-only spinner centered in plot area (<300 ms usually); chart draws.
2. Slow network: frame ~3 s instead of ~7 s; chart spinner ~3.5 s; sr-only data table ("Chart data")
   complete as soon as data arrives.
3. ECharts download fails: plot area shows warning icon (destructive color) and
   "Couldn't show this chart. Reload the page to try again." Other tiles unaffected, Refresh still
   refetches data, nothing thrown to host. A second chart shows the same message at once.
4. SSR with prefetched data: server HTML has chart tile with spinner over plot area plus data table;
   client first render identical; chart draws after ECharts arrives.
5. First Edit: toolbar changes at once; tile controls and resize handles appear when grid file arrives
   (19 kB gzip, requested with the wizard). Until then tiles stay put without controls, grid wrapper
   `aria-busy="true"`. At hand-over tile contents remount once (charts redraw from cache; table sort
   resets).
6. Grid download fails: toolbar message slot shows
   "Couldn't load moving and resizing. Check your connection and try again." with a Try again button
   (reuse `labels.retry`) that re-requests. Save, Cancel, Undo, Redo, Add widget, Edit filters, Settings
   keep working; tiles without controls. Message order in slot: `saveFailed`, this, `editFiltersFailed`.

### 5. States

Chart body: data loading/empty/data error/invalid options unchanged (component doesn't render, ECharts
not requested). Drawing code pending: `Loader2` 18 px `tl:animate-spin tl:text-muted-foreground`
`aria-hidden`, absolutely centered over plot area, from the server too, no delay/timer. Ready: chart.
Failed: `AlertTriangle` + text in the `Message` tone="error" layout (centered, `tl:text-sm`, muted text,
icon `tl:text-destructive`); data table stays. Refreshing unchanged. Disabled n/a.
Grid: view = CSS grid always; edit pending = CSS grid without controls, wrapper `aria-busy`; edit ready =
RGL; edit failed = toolbar alert + Try again; after first load = RGL both modes.

### 6. Accessibility, layout, keyboard

- Chart spinner `aria-hidden`, no announcement; tile `aria-busy` stays tied to data loading.
- Chart failure `role="status"`. Grid failure `role="alert"` in toolbar like `editFiltersFailed`; Try
  again named "Try again" with `aria-describedby` to the message. Focus never moves on its own.
- Overlay sits outside the chart's `dir="ltr"` host so its text follows page direction (decision 195);
  centered, wraps, `tl:p-2`; must fit a minimum 3x3 tile at every breakpoint (check Storybook 390 px,
  LTR and RTL). Grid RTL = existing CSS grid.
- Keyboard: view unchanged; edit keyboard move/resize arrive with tile controls (already depend on the
  wizard chunk). Focus restored inside a tile by decision 150's mechanism at the hand-over.

### 7. Developer API (additive only)

- `Labels.editLayoutFailed: string` in `@tileloom/react`, default
  "Couldn't load moving and resizing. Check your connection and try again."
- `ChartLabels.chartFailed: string` in `@tileloom/widgets` (in `LineLabels`, `BarLabels`,
  `defaultLineLabels`, `defaultBarLabels`), default "Couldn't show this chart. Reload the page to try
  again." Example: `createLineWidget({ labels: { chartFailed: '...' } })`.
- No new props, options or exports. Chunks are same-origin; CSP needs nothing new.

### 8. Budgets (`.size-limit.mjs`, never raised)

Prototype: react initial 13.13/13.25 kB; react own+wizard 26.33/30; wizard chunk 7.37/8; line with
ECharts 152.25/160; bar with ECharts 150.16/160; bar own 3.73/4; line own 4.05-4.09/4 (OVER, see
coordinator decision above). New entry: "@tileloom/react edit grid chunk (loaded the first time someone
presses Edit, unminified)", path `packages/react/dist/EditGrid-*.js`, `rolldown: false`, limit 0.75 kB
(515 B measured).

### 9. Tests

Widgets (jsdom): EChart doesn't call init until load resolves, then setOption; spinner present while
pending and aria-hidden (if kept); rejection shows role=status with chartFailed, table stays, no
unhandled rejection; unmount before resolve never calls init; StrictMode exactly one instance; update
line.test.tsx and bar.test.tsx to await the import; server.test.tsx and hydrate.test.tsx keep passing,
add a case hydrating while load pending.
React: view-only dashboard never requests EditGrid (mock import as Dashboard.wizard-chunk.test.tsx
does), never renders `.react-grid-layout`, keeps the same tile `<article>` node before/after measurement.
First Edit: one request; controls after resolve; Cancel keeps `.react-grid-layout`; second Edit no new
request. Slow/failed: toolbar buttons work, alert and Try again show, Try again re-requests.
`defaultMode="edit"` SSR + hydrate without mismatch. Rewrite expectations in Dashboard.hydrate.test.tsx
(~lines 89, 304, 382) expecting `.react-grid-layout` after measurement; table-sort focus case moves to
first Edit.
tests/build-output.test.ts: generalize scripts/react-load-files.mjs to take a dist folder and entry
name; for each widgets ESM entry (index, kpi, table, list, line, bar) no file in its static import graph
imports `echarts*` or `zrender`; line.js and bar.js each reach exactly one `echarts-*.js` only via
import(); react initial load imports only `useContainerWidth`, `getBreakpointFromWidth`,
`verticalCompactor` from react-grid-layout; `EditGrid-*.js` reached only from index.js via import() and
imports only react, react/jsx-runtime, react-grid-layout.
New tests/host-bundle.test.ts: Vite `build({ write: false })` with aliases to packages/*/dist, fixtures
in plain .js with createElement. KPI-only: entry chunk has no echarts/zrender/react-draggable/
react-resizable module, every chunk < 500 kB. KPI+line: entry no ECharts and < 500 kB, ECharts only in a
dynamically imported chunk.
Examples smoke (scripts/examples/smoke.mjs): `dataShown` polls (`until`) for chart drawing wider than
100 px. New Vite example step: press Edit, wait for "Move ..." buttons, tile rects match within 1 px,
Cancel. This browser check catches the side-effect trap.
Storybook: Line and Bar stories "Drawing code loading" and "Drawing code failed" via ChartBody and a
story-only `load`, plus RTL variants.

### 10. Docs and changeset

README: rewrite "Bundle size" bullet; short "What's in your bundle" section (table; what loads later:
ECharts on first chart draw, grid and wizard on first Edit, the form tile); Vite's warning if it appears
names the ECharts file; react-grid-layout "Used for" -> "Moving and resizing tiles in edit mode".
examples/vite, react-router, tanstack-start READMEs: replace "That is the charting library" with what
the main file and the ECharts file contain. docs/storybook/widget-types.mdx: section on loading a heavy
library in an effect rather than React.lazy, and why (SSR). docs/decisions.md: new section "What a
dashboard downloads", decision 196 (Part A, side-effect trap, single file vs split numbers) and 197
(Part B, remount at first Edit); edit decisions 14, 100, 150 and say why. ROADMAP: tick item, add
follow-ups (zod/mini for widget schemas needs owner as it changes `kpi.optionsSchema` type;
tailwind-merge replacement; wizard chunk failure crash on Add widget). No edits to docs/site-plan.md or
site docs pages.
Changeset `.changeset/smaller-first-load.md`, minor for @tileloom/react and @tileloom/widgets:
"A dashboard without charts no longer downloads the drag-and-resize grid until someone presses Edit, and
line and bar charts download ECharts when the first one draws. A Vite app with one KPI tile goes from
537 kB to 468 kB and no longer triggers Vite's 500 kB warning. New labels: `editLayoutFailed` and the
charts' `chartFailed`."

### 11. Left out on purpose

- zod/mini for built-in widgets' option schemas (type-level breaking change to `kpi.optionsSchema`;
  owner decides).
- Replacing tailwind-merge (own roadmap item).
- Preloading ECharts when a chart tile mounts before data (needs a new widget-type field).
- Splitting ECharts in two files; raising Vite's chunkSizeWarningLimit.
- Noticed: if the wizard chunk fails to download, Add widget throws through `lazy` with no error
  boundary. Own roadmap item.

## Review round 1 (2026-12-14): CHANGES REQUIRED

1. BLOCKING. First Edit remounts every tile (CSS grid -> RGL hand-over at `Dashboard.tsx:189, 583, 591-609`):
   unsent form-tile input lost, an in-flight form run aborted (so `invalidateDataSources` never runs), all
   data refetched (default staleTime 0). Seen in the built vite example. The FormTile tests were changed
   to hide it (`editOnce(rerender)`, `staleTime: Infinity` in `FormTile.test.tsx:116-124, 646, 676-682,
705, 733`). Cancel during the download still hands over later, remounting in view mode. Decision 197's
   claim that decision 150 rejected two grids in one tree is wrong (150 was about SSR before measurement).
   Fix: restore FormTile tests to origin/main form; keep tile subtrees stable across the hand-over.
   Coordinator choice: option (a), render each tile body after mount through a portal into a stable
   per-tile host element that the CSS grid cell and later the RGL cell adopt by ref (server render and
   hydration stay inline as now). Fall back to (b) (dashboard-level form state + run controller keyed by
   widget id, no refetch for hand-over mounts) only if (a) cannot fit the budgets; never raise a budget.
   Add a test: type into a form tile, first Edit, value kept, run not aborted, no extra data requests.
2. Non-blocking. Refresh button shows in edit mode while the grid is pending/failed
   (`Dashboard.tsx:583` passes `editing && !!Grid`; `WidgetTile.tsx:172`). Pass edit mode and grid
   readiness separately; hide Refresh while editing; edit controls only when ready. Test.
3. Non-blocking. Failure landing after Cancel stays cached (`Dashboard.tsx:494, 503`), next Edit shows the
   alert without re-requesting, contrary to `docs/decisions.md:2239`. Reset false->undefined when editing
   starts, or ignore rejections when not editing. Test.
4. Non-blocking a11y. Try again while still offline drops focus to body (`Dashboard.tsx:654-663`). Keep the
   button rendered (aria-disabled) while the retry is pending.
5. Non-blocking docs. Try again re-fetching a failed import() is only checked in Chromium
   (`docs/decisions.md:2238`): say so or check Firefox/WebKit.
6. Non-blocking. `Dashboard.hydrate.test.tsx` moved focus test dropped `live(container).textContent === ''`
   assertion; restore. Rewrap >100-char lines in decisions 14 and 100. Verify the "about 355 kB" in
   examples/tanstack-start/README.md.

Security: no issues. pnpm verify PASS, pnpm audit clean.

## Engineer round 2 (2026-12-14)

All six findings addressed. Finding 1 via option (a): per-widget host divs + createPortal after
measurement; EditGrid's `Cell` adopts the host in a layout effect and forwards RGL's mousedown natively.
FormTile.test.tsx restored to origin/main (one test waits for the async "Edit New order" control).
Deviations: header-button focus not restored if the grid arrives after Cancel (budget); two kept
comments moved (88 B) to fit initial load (13,240 / 13,250 B); EditGrid now imports `react`.
Known limits: scroll inside a tile resets at the hand-over; removed widgets keep an empty host until
unmount. pnpm verify passed (WIP-NOTES formatting aside, now fixed); examples smoke passed for all four.

## Review round 2 (2026-12-14): CHANGES REQUIRED

Round-1 findings 1-5 confirmed fixed (finding 6 partly: line wrap and 355 kB left).

1. BLOCKING. A scrolled list or table tile (TanStack Virtual) goes blank at the first Edit hand-over:
   detaching the host resets scrollTop without a `scroll` event, the virtualizer keeps drawing rows for
   the old offset. Reproduced: 300-row "Top products", scrollTop 3000, Edit -> scrollTop 0, no rows.
   Same after Cancel-during-download. Where: `Dashboard.tsx` `adopt` ~l.198, `EditGrid.tsx` Cell
   `useLayoutEffect` ~l.46. Fix: record scrollTop/scrollLeft of scrolled elements in each host before
   the hand-over and restore them after the Cell adopts the host (restoring fires `scroll`, the
   virtualizer resyncs); at least dispatch `scroll` after adoption. Test (jsdom or Chromium) with a
   scrolled list. Correct `docs/storybook/widget-types.mdx:107` and `docs/decisions.md:2262`.
2. Non-blocking a11y. After a successful Try again focus drops to body (`Dashboard.tsx:694-709`): set
   `focusTile.current` to the first tile's `.tl-drag-handle` when Try again had focus as the grid arrives.
3. Non-blocking. While retry is pending, Try again's `aria-describedby` (`Dashboard.tsx:701`) points at
   an element not rendered; set it only when `EditGrid === false`.
4. Non-blocking. Stale comment `packages/react/src/form/FormTile.inputs.test.tsx:379`.
5. Non-blocking. `docs/decisions.md:1378` 107-char line; rewrap to 100.
6. Non-blocking. Host map keeps removed widget ids until unmount (`Dashboard.tsx:198`): clear when the
   dashboard identity changes, or accept as documented.
7. Non-blocking. tanstack-start "about 355 kB" not re-measured by reviewer.

Security: no issues. pnpm verify PASS, pnpm audit clean, vite example smoke PASS.

## Engineer round 3 (2026-12-14)

Round-2 findings 1-5 and 7 fixed; 6 (host map cleanup) left documented in decision 197, no budget room
(initial load 13,242 / 13,250 B; edit grid chunk 735 / 750 B). Scroll and focus restore live in
EditGrid's container ref (RGL innerRef). Resize handle look moved from utility classes to one CSS rule.
pnpm verify passes; examples smoke passes for all four.

## Review round 3 (2026-12-14): CHANGES REQUIRED. Item FAILED after 3 of 3 rounds.

Not merged to main. Per the pipeline rules this branch should be deleted and the item started again from
origin/main by a later run; the code here can be read as a reference (everything else passed review).
Do not continue this branch as WIP.

1. BLOCKING. RTL regression in view mode: `.tl-grid` sets `direction: ltr` and only
   `.tl-grid:dir(rtl) > *` restores RTL (`packages/react/src/styles/tileloom.css` ~l.225-240). A host's
   Vite 8 production build (Lightning CSS) rewrites `:dir(rtl)` into `:lang(ar), :lang(he), ...`, so with
   `<html dir="rtl" lang="en">`, no lang, or `dir` on a wrapper, tiles are LTR in view mode. On main this
   only lasted until the measurement (RGL took over); now view mode stays on the CSS grid. Fix: an
   attribute rule Lightning CSS leaves alone (e.g. `:where([dir='rtl']) .tl-grid > * { direction: rtl }`
   plus a nested `[dir='ltr']` reset), or set `dir` on each host from the container's computed
   direction after measurement. Add a Vite-built smoke step with `dir="rtl" lang="en"` checking tile
   computed `direction` in view mode.
2. Non-blocking. Host map cleanup can stay documented.
3. Non-blocking. `eslint.config.js:27` comment: "The apps that tests/host-bundle.test.ts builds with Vite."

Security: no issues. pnpm verify PASS, pnpm audit clean, all four examples smoke PASS.
