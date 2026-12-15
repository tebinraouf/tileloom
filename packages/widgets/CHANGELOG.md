# @tileloom/widgets

## 0.11.0

### Minor Changes

- 808c60b: Line and bar charts now download ECharts when the first chart of their kind draws, instead of with the rest of your app. A Vite app with a KPI tile and a line chart now shows the dashboard after a first file of about 545 kB instead of 1,063 kB, and the chart follows when ECharts arrives. If that download fails, the chart says "Couldn't show this chart. Reload the page to try again." Translate it with the new `chartFailed` label. Importing `@tileloom/widgets/line` or `/bar` no longer registers ECharts parts globally. If your own code draws `lineChartOption` or `barChartOption` with `echarts/core`, register `LineChart` or `BarChart`, `GridComponent`, `LegendComponent`, `TooltipComponent` and `SVGRenderer` with `use()` yourself. In your own tests, the chart's drawing appears after an `await`.

### Patch Changes

- 615728b: Your page's element CSS no longer resizes or restyles the dashboard's own headings, buttons,
  inputs and tables. A page rule like the Vite starter's `h2 { font-size: 24px }` or
  `button:hover { border-color: … }` used to change the dashboard title, the toolbar and the
  wizard, because tileloom's styles are in cascade layers and an unlayered rule beats them. Your
  widgets and input components keep your styles.

  Existing `.tl-root …` rules that restyle tileloom's own elements, like `.tl-root h2 { … }` or
  `.tl-root button { … }`, stop working. A rule with up to two classes of specificity (0,2,0) no
  longer reaches those elements; at exactly 0,2,0 it depends on which stylesheet loads last. Start such a
  rule with `:root .tl-root` instead, as in `:root .tl-root h2 { font-size: 1.25rem }`, or use
  `!important`. Rules on `.tl-root` itself and `--tl-*` variables work as before.

  The table widget's header row, body and spacer rows now carry a class of their own, so a page's
  `tr` or `tbody` rules no longer reach them either.

- c4d484d: The dashboard no longer takes its text alignment from the page. A page that centers its text,
  like the Vite starter's `#root`, used to center tile titles, numbers and the wizard. `.tl-root`
  now sets `text-align: start`, at zero specificity, so it follows `dir="rtl"` and a host can still
  set its own on `.tl-root`. A custom widget that relied on inheriting the page's alignment now
  starts its text at the reading edge; give it a `text-align` of its own to keep the old look. The
  table widget's text column headers use `text-start`, so they match their cells in a
  right-to-left page.

  `deriveLayout` scales both edges of a tile on grids of 6 or more columns, so a row that fills the
  `lg` grid fills the `md` and `sm` grids too. Before, a dashboard 997 to 1200px wide could stop
  one column short of the toolbar's right edge. Grids under 6 columns and stored layouts are
  unchanged.

- e463a7f: The KPI card and the line and bar charts now read correctly in a right-to-left page
  (`dir="rtl"`). The KPI card showed `7.4%+`, `1,200-` and `errors 42`; it now shows `+7.4%`,
  `-1,200` and `42 errors`, with the arrow still at the start of the line. Chart labels no longer
  sit on top of the plot. Time still runs left to right, and the legend moves to the top right.
  Series names and categories from your data keep their own reading order in any page.

  Each number in the KPI card is now in a `<bdi>` element, and so is the text of your
  `comparedTo` and `ofTarget` labels, with the numbers they place in a `<bdi>` inside it. The text
  is the same, but a test that does `getByText('vs 1,000 orders')` may need to check the element
  with `toHaveTextContent` instead.

  `lineChartOption` and `barChartOption` now return series names, string categories and the axis
  name wrapped in the invisible characters U+2068 and U+2069 (FSI and PDI). If your code finds a
  series by name in the option or in ECharts, for example with `dispatchAction({ name })` or
  `legend.selected`, wrap the name the same way: `` `\u2068${name}\u2069` ``.

- Updated dependencies [6c196ca]
- Updated dependencies [f11c38a]
- Updated dependencies [29ccc0e]
- Updated dependencies [5373231]
- Updated dependencies [615728b]
- Updated dependencies [73526c2]
- Updated dependencies [c4d484d]
- Updated dependencies [fc488ed]
- Updated dependencies [2ffce8c]
- Updated dependencies [0474466]
  - @tileloom/react@0.11.0

## 0.10.0

### Patch Changes

- fb4224b: The npm descriptions and keywords now say what each package is for. The `@tileloom/core` and
  `@tileloom/react` READMEs link to the docs, the stability policy and GitHub Discussions, and
  react's also links to the frameworks with a tested example app. The `@tileloom/widgets` README
  links to GitHub Discussions. No code changes.
- b444397: The built files end with one `//# sourceMappingURL` comment. They used to end with two identical
  ones, because the build's tree-shaking step and tsup each wrote one. The source maps are
  unchanged, and nothing you import changes.
- 499b363: The line chart draws long lines quickly. A line with more than 1,000 points is thinned to 1,000
  with Largest-Triangle-Three-Buckets, which keeps its shape, its spikes and its gaps. A line of
  10 million points used to crash the tab and now paints in about 0.2 s; one of a million used to
  freeze the page for 8 s and now takes about 60 ms. The screen-reader table lists the thinned
  points.
- Updated dependencies [1ed28c4]
- Updated dependencies [c894bf3]
- Updated dependencies [fb4224b]
- Updated dependencies [b444397]
- Updated dependencies [36c2355]
  - @tileloom/react@0.10.0

## 0.9.0

### Minor Changes

- e61d241: The builds now start with `'use client'`, so a React Server Component can import `<Dashboard>` and the widgets without a wrapper file. `@tileloom/core` stays without it and runs on the server. In a server file, import core's functions from `@tileloom/core`, not from `@tileloom/react`. A bundler that rejects `export *` in a client module (webpack in Next.js) still needs your own `'use client'` file around `<Dashboard>`.

### Patch Changes

- Updated dependencies [85622e1]
- Updated dependencies [e61d241]
  - @tileloom/react@0.9.0

## 0.8.2

### Patch Changes

- @tileloom/react@0.8.2

## 0.8.1

### Patch Changes

- @tileloom/react@0.8.1

## 0.8.0

### Patch Changes

- Updated dependencies [8d8ce3d]
  - @tileloom/react@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [0191adc]
  - @tileloom/react@0.7.0

## 0.6.0

### Patch Changes

- @tileloom/react@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [94e6ef4]
  - @tileloom/react@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [b2732fc]
  - @tileloom/react@0.4.0

## 0.3.0

### Patch Changes

- Updated dependencies [dc63a75]
  - @tileloom/react@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies [eaed3cd]
  - @tileloom/react@0.2.0

## 0.1.1

### Patch Changes

- cdaa0b9: Fix dates shifting by a day west of UTC. A date-only value such as `2026-01-01` showed as "Dec 31, 2025, 7:00 PM" in the table, list and chart labels for viewers in the Americas. Dates at midnight UTC now show as that calendar day everywhere; values with a time still show in the viewer's time zone.
- @tileloom/react@0.1.1

## 0.1.0

### Minor Changes

- b86be8d: First release. Register your data sources and widget types, render a `<Dashboard>`, and let people edit it: move and resize tiles with the mouse or keyboard, add widgets through the wizard, bind parameters to values from your page, and save the dashboard JSON wherever you like. `@tileloom/widgets` adds a KPI card, line and bar charts, a table and a list.
- 82c40e6: Add the bar chart (`@tileloom/widgets/bar`), on its own entry point like the line chart. Series become side-by-side or stacked bars, vertical or horizontal, on a category axis that starts at zero, with the same colors, number formats and screen-reader table as the line chart. `createBarWidget` takes your own labels and locale. The line chart's `LineLabels` is now the shared `ChartLabels` type, kept under its old name too.
- c757a50: Add the KPI card (`@tileloom/widgets/kpi`): a value, its change from `previous`, and progress toward an optional target, with number, percent and currency formatting through `Intl`. `createKpiWidget` takes your own labels and locale. `@tileloom/react` now exports the saved dashboard type as `DashboardJson`, and its stylesheet covers the built-in widgets.
- 2c06232: Add the line chart (`@tileloom/widgets/line`), drawn with ECharts' SVG renderer and imported from its own entry point so other apps never load ECharts. It takes series results on a date, number or category axis, with up to three dashed comparison lines, and gives screen readers a table of the values. Charts take their colors from the new `--tl-chart-1` to `--tl-chart-5` tokens, which the shadcn presets map to shadcn's chart colors. Widgets now get the same parsed options object until the options change, so their memos hold across renders.
- 39d2ec7: Add the list widget (`@tileloom/widgets/list`, also exported from the package root). Each row of a table result becomes an item with main text, an optional second line and a value on the right, chosen by column type or named in the options. Lists over 100 items render only the items in view, as tables do.
- 48b8bd1: Add the table widget (`@tileloom/widgets/table`, also exported from the package root), built on TanStack Table. It formats cells by column type, sorts by clicking a header, and renders only the rows in view when there are more than 100, using TanStack Virtual. `createTableWidget` takes your own labels and locale.

### Patch Changes

- Updated dependencies [8504bce]
- Updated dependencies [f5e09d4]
- Updated dependencies [321a101]
- Updated dependencies [39e8ad6]
- Updated dependencies [b86be8d]
- Updated dependencies [ef30f48]
- Updated dependencies [3f21deb]
- Updated dependencies [69629e1]
- Updated dependencies [e4898c0]
- Updated dependencies [25de84b]
- Updated dependencies [ffb2f54]
- Updated dependencies [c757a50]
- Updated dependencies [2c06232]
- Updated dependencies [e97fd63]
  - @tileloom/react@0.1.0
