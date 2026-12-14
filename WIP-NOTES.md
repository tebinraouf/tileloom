# WIP: smaller first JavaScript file, attempt 2 (ROADMAP Next: "A new Vite app with one KPI tile ... 537 kB")

The first attempt (branch wip/smaller-first-load, which can't be deleted from here) failed 3 review rounds. This is a fresh start from origin/main 6d48dd3 with a smaller scope: docs plus charts loading ECharts with import(). Review rounds used: 0 of 3.

## Status

- DONE: merged to main as 808c60b; delete this branch.

- 2026-12-14 12:xx UTC: design spec written (below).
- Engineer round 1 done: pnpm verify passes; line own code 4,000 of 4,000 B (no headroom). Deviations: current option applied in the option effect (deps include engine) to save 3 B; example READMEs describe the files that really warn (only ECharts in tanstack-start and react-router); kept charts-chunk.test.tsx from attempt 1.

## Coordinator decisions

- Budgets are never raised. If the line/bar own-code budget doesn't fit, follow the spec's trims then fall back to docs only.

# Design spec: what's in the first JavaScript file, and charts that load ECharts when they draw

**Roadmap item:** ROADMAP.md › Next › "A new Vite app with one KPI tile … 537 kB …"
**Designer:** product design (no production code). Measured on 2026-12-14 against local `main` (6d48dd3) built with `pnpm build`, using Vite 8.4.2 (Rolldown, Lightning CSS) and React 19.3.1, with Chromium via Playwright.

## 0. Decision on scope

The earlier attempt shipped two changes:

- **Part A:** charts download ECharts on demand.
- **Part B:** view mode drops react-grid-layout.

Part B caused every blocking finding across the three review rounds:

- tiles remounted on the first Edit, so form input and data were lost;
- a scrolled list went blank;
- focus dropped to `<body>`;
- view mode lost right-to-left once Lightning CSS rewrote `:dir()`.

Fixing those needed portals, scroll restore, focus repair and a native mousedown bridge. It left the react initial load at 13,242 of 13,250 B and the new grid chunk at 735 of 750 B, so it would break again with almost any change.

**This spec ships two things:**

1. **Docs** that say exactly what is in the file and what loads later. This is the required half of the roadmap item.
2. **Part A only.** Line and bar charts download ECharts with `import()` when the first chart of that type draws.

Part A touches 2 widget files, 1 component and 2 new 10-line modules. It adds no new public API apart from one label. Every review round passed it.

**What the user gets (measured, minified / gzipped, Vite 8.4.2):**

| App              | Before                                   | After                                                                                                            |
| ---------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| KPI only         | 535.9 kB / 161.7 kB, warns               | unchanged, still warns. The docs explain why.                                                                    |
| KPI + line chart | 1,063.0 kB / 340.3 kB in one file, warns | main file ≈ 544.5 kB / 164.9 kB, plus ECharts ≈ 518 kB / 176 kB loaded after first paint. Both files still warn. |

For end users, a chart dashboard's frame, KPI tiles and other tiles appear after about half the bytes. The chart follows when ECharts arrives, which happens alongside the data request rather than in front of it. The "after" figure was measured as the current build with `echarts`, `zrender` and `tslib` made external; the engineer must re-measure the real build.

**Why not also get the KPI-only build under 500 kB?** It is at 535,881 B. I checked that Vite's limit is 500,000 bytes, not 512,000: with the limit at 530 kB the 535.9 kB file still warns. Only two changes save more than 36 kB:

- **Taking view mode off react-grid-layout** (about 68 kB saved). This is Part B, which is not safe to redo here. It goes on the roadmap with what we learned.
- **zod/mini for the built-in widgets' option schemas** (about 92 kB saved, which gives about 444 kB). This changes the exported types of `kpiOptionsSchema`, `kpi.optionsSchema` and the others (classic `.extend()` and friends go away), which is a breaking change. Under the rules that is the owner's decision. Also, any app that follows the README quickstart already imports `zod` classic itself, so for those apps the 92 kB is shared and the saving would be zero.

tailwind-merge (30.6 kB) is too small on its own to clear the warning.

**Fallback, decided now:** if `@tileloom/widgets/line (own code)` or the bar one cannot fit in 4 kB after the trims in §8, ship the docs alone (§10, written for the current behaviour) and record why in decision 196. Never raise a budget.

## 1. User problem

- **Developers.** A new Vite app with one KPI tile prints Vite's "Some chunks are larger than 500 kB after minification" on its first build. Nothing says what is in that file. `examples/vite`, `examples/tanstack-start` and `examples/react-router` READMEs say the warning is "the charting library", which is wrong for a KPI-only app: it contains no ECharts.
- **End users of chart dashboards.** Nothing appears until one 1,063 kB file (340 kB gzipped) has downloaded and parsed. The KPI tile waits for chart code it does not use.
  - With Chromium throttled to 1.6 Mbit/s and 150 ms latency, the first tile appeared after about 6.0 s in all three right-to-left test pages.
  - About half of those bytes are ECharts.

## 2. What is in the file today (KPI only, minified; measured by making each group external)

| What                                                                             | kB    |
| -------------------------------------------------------------------------------- | ----- |
| React, React DOM, scheduler                                                      | ≈ 218 |
| Zod 4 classic, used by the built-in widgets' option schemas                      | 92.3  |
| react-grid-layout + react-draggable + react-resizable + fast-equals + prop-types | 90.3  |
| TanStack Query                                                                   | 35.9  |
| tailwind-merge                                                                   | 30.6  |
| `@tileloom/react` + `@tileloom/core`                                             | ≈ 46  |
| KPI widget, Lucide icons (7.3), TanStack Store (6.1), the rest                   | ≈ 23  |
| ECharts                                                                          | 0     |

Already lazy today: the wizard with TanStack Form (`AddWidgetDialog`, `forms`), `EditFiltersDialog`, `FormTile`, `HostField`, `HostFilter`.

KPI + line adds ECharts and zrender, about 518 kB, into the same entry file, because `line.tsx` and `bar.tsx` register ECharts at module top and `charts/EChart.tsx` imports `init` as a value.

## 3. Approach (Part A, `@tileloom/widgets` only; `@tileloom/react` is untouched)

1. **New modules** `packages/widgets/src/charts/echarts-line.ts` and `echarts-bar.ts`. Each one imports `init` and `use` from `echarts/core`, plus its chart, components and `SVGRenderer`. Each exports:
   ```ts
   export const init = (node: HTMLElement) => {
     use([LineChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);
     return initECharts(node, null, { renderer: 'svg' });
   };
   ```
   Registration must happen **inside** `init`, never at module top. The package has `"sideEffects": false`, and Rolldown dropped a top-level `use()` in the earlier attempt: the chart drew nothing and threw `ra[o] is not a constructor`. Put a code comment there that says so.
2. **`line.tsx` and `bar.tsx`** keep only `import type` from `echarts/*`, and remove the top-level `registerECharts(...)`. Each module holds one cached promise:
   ```ts
   let engine: ReturnType<LoadECharts> | undefined;
   const load = () => (engine ??= import('./charts/echarts-line'));
   ```
   - This means one download per chart type per page life.
   - A rejected download stays cached until reload, which matches the copy "Reload the page" and decision 158's HostField.
   - `load` is passed through `ChartBody` (new prop `load`) to `EChart`. `ChartBody` and `EChart` are internal; neither is exported from the package.
3. **`EChart`**:
   - Takes `load: LoadECharts` (`() => Promise<{ init: (node: HTMLElement) => EChartsType }>`) and `failed: string`.
   - State `engine: {init} | false | undefined`, which is undefined on the server and on the first client render. Server HTML and hydration are therefore byte-for-byte as today.
   - Effect 1 (`[load]`): `load().then(setEngine, () => setEngine(false))`.
   - Effect 2 (`[engine]`): if `engine` is truthy, call `engine.init(node)`, add the ResizeObserver, **apply the current option immediately**, and on cleanup dispose as today.
   - The option effect (`[option, themeVersion]`) must do nothing while there is no chart. It must never call `readChartTheme` on a missing node.
4. **Not `React.lazy`/Suspense.** Decision 100 explains why: a suspended lazy component in `renderToString` caused a recoverable hydration error.
5. **CommonJS** stays one file; tsup inlines the `import()`. The new ESM chunks are chunks, not entries, so they get no `'use client'` (decision 99).
6. **Comments to update** to the new truth: `packages/widgets/src/index.ts` line 1-2 and the `EChart` doc comment.

## 4. Interaction flow

**End user, KPI + line dashboard, client-rendered app:**

1. The host page shows whatever it shows until the main file has run. This is the host's concern and is unchanged.
2. The dashboard frame appears, and each tile shows the existing "Loading" state while its data loads. This now happens after about 165 kB gzipped instead of 340 kB.
3. The KPI shows its number as soon as its data arrives.
4. The chart tile's data arrives. The tile loses "Loading" and shows its title and Refresh button. The plot area is **empty**: no spinner, as the coordinator decided because the budget does not fit one. The chart component starts the ECharts download at this moment. The screen-reader table "Chart data" is already complete.
5. ECharts arrives (fast connection: under 300 ms; 1.6 Mbit/s: about 1 s). The chart draws with ECharts' existing animation. A second line chart on the page draws at once; a first bar chart downloads its own small file, and the ECharts core is shared in the host's build.

**Server rendering with prefetched data:**

- Server HTML: the chart tile with an empty plot area plus the table, exactly as today.
- The client's first render is identical. After hydration the download starts, and the chart draws when it arrives.
- The pre-measure remount (decision 150) calls `load()` again and gets the cached promise, so there is no second request.

**ECharts download fails:**

- The plot area of that chart tile shows a warning icon and "Couldn't show this chart. Reload the page to try again."
- The data table stays. Other tiles are unaffected, and Refresh still refetches data (the message stays).
- Every other chart of the same type shows the same message at once. Nothing is thrown to the host, and there is no unhandled rejection.

**Edit mode:** unchanged. react-grid-layout stays in the main file, so tile controls and drag/resize appear immediately on Edit, and the wizard chunk loads as today. There is no grid chunk, so there is no focus hand-over to design. Charts in edit mode behave as in view mode.

**Developer, `vite build`:**

- **KPI only:** unchanged. One ≈ 536 kB file, the warning is printed, and the README section explains it.
- **KPI + line:** the entry file is ≈ 545 kB and ECharts is in its own file of ≈ 518 kB, loaded with `import()`. Vite's warning lists both. With line and bar together, Rolldown puts ECharts core in a shared chunk plus a small chunk per type; the docs must not promise file names.
- **Dev servers:** the first chart must draw **without** Vite's "new dependencies optimized … reloading" full-page reload. Check `pnpm dev` (playground, workspace source) and `examples/vite` `vite` dev. If the playground reloads, add `echarts/core`, `echarts/charts`, `echarts/components` and `echarts/renderers` to the playground's `optimizeDeps.include`. Never ask hosts to do this; check the packed example.

## 5. States (chart body)

| State                                                 | What shows                                                                                                                                                                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Data loading / waiting / data error / invalid options | Unchanged. These come from `WidgetTile`; the chart component is not rendered and ECharts is not requested.                                                                                                               |
| Drawing code pending (new)                            | Empty plot area: the existing `<div aria-hidden dir="ltr" class="tl:h-full tl:min-h-24 tl:w-full">` with no children. The table is present. Tile `aria-busy` stays tied to data and stays `false`. No timer, no spinner. |
| Ready                                                 | As today.                                                                                                                                                                                                                |
| Drawing code failed (new)                             | The host div is **replaced** by the message block (see below), at the same height. The table stays.                                                                                                                      |
| Refreshing                                            | Unchanged.                                                                                                                                                                                                               |
| Hover / focus / disabled                              | Nothing new is interactive.                                                                                                                                                                                              |
| Empty data                                            | Unchanged; ECharts still loads and draws empty axes as today.                                                                                                                                                            |

**The failure block.** It repeats `Message tone="error"` from `@tileloom/react`, which widgets cannot import:

- **Container:** `<div role="status" class="tl:flex tl:h-full tl:min-h-24 tl:flex-col tl:items-center tl:justify-center tl:gap-2 tl:p-2 tl:text-center tl:text-sm tl:text-muted-foreground">`.
- **Icon:** `<AlertTriangle aria-hidden size={18} class="tl:text-destructive" />` from lucide-react.
- **Text:** `<p class="tl:m-0">{labels.chartFailed}</p>`.
- **Class rule:** every element must carry a `tl:` class, because the decision 194 smoke lists unmarked elements.
- **Placement:** not inside the `aria-hidden` element and not inside `dir="ltr"`, so its text follows the page direction (decision 195).

## 6. Accessibility

- **Accessible names:** no new controls and no focusable elements, so tab order is unchanged. No focus movement ever.
- **Pending state:** silent. Screen-reader users already have the full table, captioned "Chart data".
- **Failed state:** `role="status"` (polite). It is announced once if the screen reader picks up the insertion; nothing is lost either way, because the data is in the table.
- **Keyboard:** unchanged in view and edit mode.
- **Contrast:** uses the existing tokens, `muted-foreground` and `destructive`, like the tile error message. No theme is forced.

## 7. Narrow widths and right-to-left

- **Narrow widths.** The failure block must be fully visible in the smallest chart tile (`minSize` 3×3, row height 48, so the body is about 110 px):
  - at 200×110 px it is 3 text lines, icon and padding, about 102 px;
  - at 390 px phone width (xxs, full-width tile) it is 2 lines.
  - Verify in the new story at a 200×110 px body, LTR and RTL. The text wraps with no ellipsis. The tile body's existing overflow applies if a host shrinks rows below 48.
- **Right-to-left.** This change adds **no CSS and no direction-dependent selector**. The failure text inherits direction from the tile, so it is right-aligned-by-centering in RTL. The ECharts element keeps `dir="ltr"` (decision 195).
- **Lightning CSS cases.** All three were checked in Chromium on a Vite 8 production build of main with `styles.css` imported:
  - `<html dir="rtl" lang="en">`
  - `<html dir="rtl">` with no lang
  - `<div dir="rtl">` wrapper

  In all three, after measurement the tiles (react-grid-layout) compute `direction: rtl`, and the chart is drawn left to right as decision 195 requires. Part A does not change this.

- **Pre-existing bug, not caused or fixed here (goes on the roadmap).** Vite 8's Lightning CSS (targets chrome111, edge111, firefox114, safari16.4) rewrites main's `.tl-grid:dir(rtl) > * { direction: rtl }` into `.tl-grid:is(:lang(ae), :lang(ar), … :lang(yi)) > *`.
  - Wrapping the rule in `:is()`, `:where()` or `@supports selector(:dir(rtl))` gets rewritten too; I checked each with lightningcss 1.33.0.
  - So in all three cases above, tiles in the **pre-measure** CSS grid compute `direction: ltr`, for one frame in a client app and until hydration plus measurement in an SSR app. I confirmed this in Chromium with a MutationObserver on the first `.tl-grid > *`: `ltr` in all three.
  - Only the pre-measure grid is affected. Part A's failure message can only appear after effects run, which is normally after the hand-over to react-grid-layout.

## 8. Public API and budgets

**Additive only:**

- `ChartLabels.chartFailed: string`, therefore also on `LineLabels` and `BarLabels`. Default: `"Couldn't show this chart. Reload the page to try again."`, in `defaultChartLabels` (= `defaultLineLabels`, `defaultBarLabels`).
- Usage: `createLineWidget({ labels: { chartFailed: 'تعذر عرض هذا المخطط. أعد تحميل الصفحة للمحاولة مرة أخرى.' } })`.
- Adding a member to a labels interface follows the project's existing pattern.

**Behaviour change to call out:** importing `@tileloom/widgets/line` or `/bar` no longer registers ECharts parts globally. A host that draws `lineChartOption` or `barChartOption` with its own `echarts/core` instance must call `use([...])` itself.

No new props, options, exports or CSP needs (chunks are same-origin).

**Budgets (`.size-limit.mjs`): no edits, and none raised.**

| Entry             | Now       | Limit  | After the change                                       |
| ----------------- | --------- | ------ | ------------------------------------------------------ |
| line (own code)   | 3.69 kB   | 4 kB   | the earlier attempt measured 3,989 B without a spinner |
| bar (own code)    | 3.32 kB   | 4 kB   |                                                        |
| line with ECharts | 151.8 kB  | 160 kB | about 152.3 kB                                         |
| bar with ECharts  | 149.72 kB | 160 kB |                                                        |

All `@tileloom/react` entries are unchanged.

If line's own code goes over, trim in this order, then fall back to docs only (§0):

1. Drop the `AlertTriangle` icon, keeping the text.
2. Shorten comments that the build keeps.
3. Share one `load` helper shape.

## 9. Tests (each fails on current main unless noted)

1. **`packages/widgets/src/charts/EChart.test.tsx`** (new, jsdom, `ChartBody` with a controllable `load`):
   - `load` is called once on mount and `init` is not called before it resolves. The host div is empty, there is no `role=status`, and the "Chart data" table is present.
   - After resolve, `init` is called with the `[dir="ltr"]` element and `setOption(option(theme), {notMerge:true})` is called.
   - Unmount before resolve, then resolve: `init` is never called.
   - Under `StrictMode`: exactly one `init`, and one `dispose` on unmount.
   - Rejection: `role=status` with custom `chartFailed` text. It is not inside `[dir]` and not inside `[aria-hidden]`, its svg is `aria-hidden`, the table remains, and no `unhandledRejection` occurs (listen on `process`).
   - The default English copy is exact.
2. **`line.test.tsx`, `bar.test.tsx`, `hydrate.test.tsx`, `server.test.tsx`.** They keep mocking `echarts/core`, which `echarts-*.ts` imports, so the mock still applies. Change synchronous chart assertions to `await` (`findBy…` or `waitFor`). Add to hydrate: hydrate a server-rendered chart with prefetched data while the download is pending. It must give no recoverable error and no markup change, and the chart initialises once it resolves.
3. **`tests/build-output.test.ts`** (new describe, reads `packages/widgets/dist`):
   - Among the ESM `.js` files, exactly two import from `echarts`/`zrender` in any form (`from"echarts`, `from 'echarts`, `import "echarts`): one matching `/^echarts-line-.*\.js$/` and one matching `/^echarts-bar-.*\.js$/`.
   - `line.js` refers to its chunk only as `import("./echarts-line-…")`, never with `from` or a bare `import`; the same holds for `bar.js`.
   - No other dist file mentions either chunk name.
   - No new script is needed; do not generalise `scripts/react-load-files.mjs`.
4. **`tests/host-bundle.test.ts`** (new). Use Vite's `build({ configFile:false, write:false })`, alias `@tileloom/*` to `packages/*/dist`, set `NODE_ENV=production` around the build, and use plain-JS fixtures in `tests/host-bundle/` built with `createElement` (the earlier branch has `kpi.js` and `kpi-line.js` to reuse).
   - **KPI only:** no chunk contains an `echarts`/`zrender` module. This passes on main and guards against regressions.
   - **KPI + line:** the entry chunk contains no ECharts module, and its `code.length` is below the main value of 1,063,000. Every chunk with ECharts is a dynamic entry and is not in the entry's static `imports` closure. Assert facts; do not assert the 500 kB warning, which this change does not remove.
   - Add the fixtures folder to `eslint.config.js` globals with the comment "The apps that tests/host-bundle.test.ts builds with Vite."
5. **`scripts/examples/smoke.mjs` `dataShown`:** wrap the chart-width check in `until(…, 'a chart drawing wider than 100px')`. This is the browser check that catches the side-effect trap in all four examples (Vite, Next webpack and Turbopack, React Router, TanStack Start). Run `pnpm test:examples`, and `pnpm --filter crm build && pnpm --filter crm smoke`. If the CRM smoke checks charts synchronously, poll there too. `scripts/examples/stories.mjs` already waits for widget elements to have children; confirm the Right to left stories still pass.
6. **Storybook.** Add `line.stories.tsx` stories "Drawing code failed" and "Drawing code failed, right to left":
   - `ChartBody` with `load={() => Promise.reject(new Error('offline'))}` inside a 200×110 px box styled like a tile body;
   - the RTL story uses the same `dir` mechanism as the existing Right to left story;
   - the a11y addon must report no violations.

   No "loading" story is needed, since that state is blank.

7. `pnpm verify` passes (`format:check`, `check:readme`, `audit`, `lint`, `build`, `typecheck`, `test:coverage`, `check:package`, `size`).

## 10. Docs and copy (exact; replace numbers marked ≈ with the engineer's own measurements)

**README.md, Goals bullet** (replace lines 34-35):

> - Bundle size is checked on every pull request. Edit-mode code loads when someone presses Edit, and the line and bar charts download their drawing library when the first chart draws. [What your app downloads](#what-your-app-downloads) lists the rest.

**README.md, new subsection** at the end of `## Quickstart`, after "Fetching data on the server" and before `## Actions`, headed `### What your app downloads`:

> A Vite app with one KPI tile and nothing else builds to one JavaScript file of about 536 kB (162 kB gzipped). Vite warns about any file over 500 kB, so your first build prints "Some chunks are larger than 500 kB after minification". The build still succeeds. This is what is in that file:
>
> | What                                                      | Minified     | Shared with the rest of your app                      |
> | --------------------------------------------------------- | ------------ | ----------------------------------------------------- |
> | React and React DOM                                       | about 218 kB | Yes                                                   |
> | Zod, which the built-in widgets use for their options     | 92 kB        | Yes, if your code imports `zod` (the quickstart does) |
> | react-grid-layout and its drag and resize helpers         | 90 kB        | No                                                    |
> | TanStack Query                                            | 36 kB        | Yes, if your app uses it                              |
> | tailwind-merge                                            | 31 kB        | No                                                    |
> | `@tileloom/react` and `@tileloom/core`                    | about 46 kB  | No                                                    |
> | The KPI widget, Lucide icons, TanStack Store and the rest | about 23 kB  | Partly                                                |
>
> Other code arrives in files of its own, only when it's needed:
>
> - ECharts, the drawing library of the line and bar charts: about 518 kB (176 kB gzipped), downloaded when the first chart draws. The rest of the dashboard doesn't wait for it, and the chart's area stays empty until it arrives. Vite names this file in its warning too.
> - The add-widget wizard and TanStack Form, when someone presses Edit.
> - The filter editor, when someone opens Edit filters.
> - The form tile, when a dashboard has one.
>
> With a KPI tile and a line chart, the first file is about 545 kB (165 kB gzipped). Earlier versions put the charts' code in it too, for 1,063 kB in one file.
>
> The warning is advice, not an error. To keep all of this away from pages that show no dashboard, load the component that renders `<Dashboard>` with React's `lazy`. The [Vite guide](https://tebinraouf.github.io/tileloom/docs/vite#chunk-size) shows how.

**`examples/vite/README.md`** (lines 19-21; the engineer confirms which files exceed 500 kB in that example):

> `npm run build` and `npm start` run the production build on http://127.0.0.1:3000. The build prints Vite's warning about chunks larger than 500 kB, for two files: the app's main file (React, tileloom, the libraries it uses and the example's own code) and the ECharts file that the line chart downloads when it first draws. Both are expected. [What your app downloads](../../README.md#what-your-app-downloads) says what is in them.

- **`examples/tanstack-start/README.md`** (lines 20-22): use the same wording with its own measured files. Drop the unverified "about 355 kB" unless it has been re-measured.
- **`examples/react-router/README.md`** (line 20): replace "(the charting library)" with "(the app's main file and the ECharts file the charts download when they first draw; see [What your app downloads](../../README.md#what-your-app-downloads))". Keep the rest of that paragraph.

**`docs/storybook/widget-types.mdx`**, short section "A widget that needs a large library":

> Load it in an effect with `import()` and keep the module promise in a variable, as the built-in charts do with ECharts. Draw nothing, or a placeholder, until it arrives. Don't use `React.lazy` for it: a dashboard can render on the server, and a component that suspends there makes React report a hydration error in the browser. Register anything the library needs inside the function you call after the import, not at the top of the module. Packages marked `"sideEffects": false` can have a top-level call removed by the host's bundler.

**`docs/decisions.md`**, new section `## What a dashboard downloads` ("Decided on 2026-12-14, from the roadmap item about the Vite app with one KPI tile."), **decision 196**. It must cover:

- the KPI-only breakdown table and the before/after numbers from §0;
- the `import()`-in-an-effect design and why not `lazy`;
- the cache and the failed-download behaviour;
- the side-effect trap;
- one file per chart type: the earlier attempt measured a two-file split at 159.84 of 160 kB, adding 3.4 kB gzipped;
- the coordinator's choices: no spinner, because it does not fit the 4 kB own-code budget, and budgets are never raised;
- the `use()` registration change for hosts;
- the size-limit figures before and after;
- what was left out (§11), including Part B's lessons: remount at the first Edit, focus, scroll, and Lightning CSS's `:dir()` rewrite.

Also append one sentence to decision 30: "Since decision 196 each chart downloads these parts with `import()` when the first chart of its type draws."

**ROADMAP.md:**

- Tick the item with: "The README's What your app downloads lists the file; line and bar charts download ECharts when the first one draws, so a KPI and line chart app's first file went from 1,063 kB to about 545 kB (decision 196). A KPI-only app still warns; see the next items."
- Add follow-ups:
  1. A view-only dashboard still downloads react-grid-layout's drag and resize code (about 68 of its 90 kB). Moving view mode off it brings a KPI-only Vite app to about 468 kB, under the warning. Tried in December 2026: the first Edit must keep each tile's state (unsent form input, scroll position, focus), and the grid's right-to-left rule must survive Lightning CSS (decision 196).
  2. The built-in widgets' option schemas use zod's classic API (92 kB). zod/mini would bring a KPI-only app to about 444 kB, but it changes the exported types of `kpiOptionsSchema` and the others: owner decision. Apps that import `zod` themselves already share it.
  3. Replace tailwind-merge (31 kB) in tileloom's `cn`.
  4. In a right-to-left page built with Vite 8, tiles read left to right until the dashboard has measured its width (in a server-rendered page, until hydration). Lightning CSS rewrites `.tl-grid:dir(rtl)` into `:lang(ar, he, …)` selectors, which `<html dir="rtl" lang="en">`, a page without `lang`, and `dir` on a wrapper don't match (found designing decision 196, 2026-12-14).

**`docs/site-plan.md`**, one bullet next to the Vite guide notes:

> Once the release with decision 196 is on npm, update the Vite guide's "The build warns that a chunk is larger than 500 kB" (#chunk-size): the main file no longer holds the charting library, which comes in a file of its own when the first chart draws.

Do not edit `VitePage.tsx` now, because the site describes the published version.

**Changeset** `.changeset/charts-load-echarts.md`, `'@tileloom/widgets': minor`:

> Line and bar charts now download ECharts when the first chart of their kind draws, instead of with the rest of your app. A Vite app with a KPI tile and a line chart now shows the dashboard after a first file of about 545 kB instead of 1,063 kB, and the chart follows when ECharts arrives. If that download fails, the chart says "Couldn't show this chart. Reload the page to try again." Translate it with the new `chartFailed` label. Importing `@tileloom/widgets/line` or `/bar` no longer registers ECharts parts globally. If your own code draws `lineChartOption` or `barChartOption` with `echarts/core`, register `LineChart` or `BarChart`, `GridComponent`, `LegendComponent`, `TooltipComponent` and `SVGRenderer` with `use()` yourself. In your own tests, the chart's drawing appears after an `await`.

## 11. Deliberately left out

- **Part B** (view mode without react-grid-layout). It is the only tileloom-side way to clear the warning for KPI-only, but it needs tile-state-preserving hand-over (portals or dashboard-level state) and RTL handling that survives Lightning CSS. It goes on the roadmap with the lessons.
- **zod/mini in widget schemas** (breaking types; owner decision) and **tailwind-merge replacement**: roadmap.
- **Fixing the pre-measure `:dir(rtl)` rewrite** (pre-existing; roadmap item 4 with evidence). Attribute selectors were rejected by decision 100 because of LTR islands; the next designer chooses.
- **A spinner or skeleton** in the plot area while ECharts downloads (coordinator: drop it rather than raise the budget).
- **Preloading ECharts** before the chart's data arrives. That needs a widget-type hook, which is new API, or an eager module-level import, which would download ECharts for apps that register charts but show none.
- **A Try again for the chart's failed download.** Browsers differ on re-fetching a failed `import()`, so the copy asks for a reload.
- **Splitting ECharts in two** to get under 500 kB (over the 160 kB budget); raising `chunkSizeWarningLimit`; and recommending Rolldown `advancedChunks` configuration in docs, which is version-specific.

Temporary measurement scripts were removed from the repo. The fixtures and screenshots are in /tmp/claude-0/-home-user-tileloom/f61fab3d-d95e-5d2b-80a9-d562b81a960d/scratchpad/hb, /tmp/claude-0/-home-user-tileloom/f61fab3d-d95e-5d2b-80a9-d562b81a960d/scratchpad/shot-rtl-en.png (and the matching `shot-*.png` files), /tmp/claude-0/-home-user-tileloom/f61fab3d-d95e-5d2b-80a9-d562b81a960d/scratchpad/look.cjs and /tmp/claude-0/-home-user-tileloom/f61fab3d-d95e-5d2b-80a9-d562b81a960d/scratchpad/pre.cjs. The working tree is clean.

## Review round 1 (2026-12-14): PASS

Non-blocking nits left open: decisions.md 196 code span split across lines; README "162 kB" vs decision "about 161 kB"; line own code at 4,000/4,000 B; changeset could say a full `LineLabels` object now needs `chartFailed`. Security: clean.
