# WIP: right-to-left KPI change line and chart axes

Roadmap item (ROADMAP.md, Next): "In a right-to-left page (`dir="rtl"`) the KPI tile's change line
reads "7.4%+ ↑" because the sign and arrow are reordered by the bidi algorithm, and the line
chart's first y-axis label overlaps the first data point..."

## Status

DONE: merged to main as e463a7f. Delete this branch.

- [x] Design spec (below), run of 2026-12-14 06:05 UTC
- [x] Engineer (built to spec; pnpm verify passes; deviations: RTL legend at right: 0 keeps ECharts 5px padding, bdi has tl:inline for decision 194, only string bar categories isolated)
- [x] Review round 1: CHANGES REQUIRED (2 blocking)
- [x] Engineer pass 2 (all 8 findings addressed; new CI browser check scripts/examples/stories.mjs run by test:examples)
- [x] Review round 2: PASS (non-blocking only; long prose lines rewrapped by coordinator)

Review rounds used: 2 of 3.

## Design spec

Status: ready for engineering. No new public API. Small additive internal type change.

### 1. What the designer found (Storybook, Chromium, `dir` on `<html>`)

KPI tile, `dir="rtl"`, locale en-US: change amount draws `7.4%+`, `12.2%+`, `7.4%-` (should be
`+7.4%`, `-7.4%`); negative main value `1,200-` (should be `-1,200`); value with unit `errors 42`
(should be `42 errors`); negative previous after an Arabic label `1,290- مقابل` (should be
`-1,290 مقابل`).

- The arrow is a flex item, so in RTL it already sits on the right, at the start of the line.
  Correct. Only the number is garbled.
- Cause: a leading `+`/`-` before Latin digits has no strong direction; in an RTL paragraph bidi
  attaches it to the right of the digits. Same for a unit after a number.
- Locale-aware formatters are already correct: CLDR embeds direction marks. `ar-EG`/`ar-SA`
  (Arabic-Indic digits, ALM around), `ar`, `ar-AE`, `ar-MA`, `he-IL` (Latin digits with LRM),
  `fa-IR`. The fix must not disturb CLDR output.

Line and bar charts in RTL: y-axis labels drawn over the first points; legend labels overlap
their swatches; horizontal bar category labels hidden behind the bars; Latin negatives on the axis
read `500-`. One cause: the SVG renderer writes `text-anchor="end"/"start"`, which in SVG is
relative to the inherited CSS `direction`. ECharts 6.1.0 has no RTL support. Verified fix:
`direction: ltr` on the chart host element puts every label where it is in LTR.

### 2. User problem

- Readers of an Arabic or Hebrew app see wrong numbers (`7.4%+`, `1,200-`) and illegible charts.
- Developers set `dir="rtl"` as decision 29 tells them and get a broken dashboard, with no knob to
  fix it, and they shouldn't need one.

### 3. Principles

1. Follow the page's `dir` automatically. No option, no prop. Works with `dir` on `<html>`, a
   wrapper, or an LTR island inside an RTL page.
2. Numbers keep their own direction: each formatted number is a first-strong isolate
   (`dir="auto"` semantics). The rest of the line follows the page.
3. Layout mirrors, glyphs don't. Arrow stays at the start of the change line (right in RTL);
   up/down arrows are vertical so are not mirrored; the target bar already fills from the right
   in RTL, unchanged.
4. The chart plot area is not mirrored by default: time runs left to right, y-axis on the left.
   Only the legend moves to the reading start. Evidence: 84% of 37 Arabic-outlet charts start the
   x-axis on the left (Alebri, VIS 2024); Hebrew math notation is LTR; AG Charts leaves axis
   direction alone in RTL; ECharts has no RTL mode; matches decisions 21/29 (grid columns run
   left to right in RTL, mirroring the grid left for later). Counter-evidence: Material, Mozilla,
   Datawrapper mirror linear time, so mirroring is a reasonable opt-in later, not a silent default.

### 4. Rendering spec

#### 4.1 KPI change line

DOM order stays: arrow, sr-only direction word, amount, then "compared to".

- Latin digits, en-US, rise: `vs $55,210   +12.2% ↑` with `↑` at the right edge.
- Latin digits, Arabic labels: `$55,210 مقابل   +7.4% ↑`, `+7.4%` one unit, sign left of digits.
- Fall: `... -7.4% ↓`.
- Arabic-Indic (`ar-EG`): arrow at the right edge, CLDR string untouched.
- Hebrew (`he-IL`): CLDR LRM already correct, untouched.
- No change: `vs 4.1%  —`, unchanged.

Rule: every formatted number the KPI card renders is a first-strong isolate: the main value, the
change amount, the previous value inside `comparedTo`, the share and target inside `ofTarget`.
A string `value` from data ("مكتمل", "N/A") is isolated too.

The `<p>` elements keep the page direction (`text-align: start` still right-aligns in RTL). Do NOT
put `dir="auto"` on the `<p>`.

Implementation guidance:

- Main value and change amount: wrap the formatted text in `<bdi>` inside the existing element.
  Keep the sr-only word outside the `<bdi>`.
- Numbers interpolated into label strings (`comparedTo`, `ofTarget`), Option A (recommended): call
  the label function with private-use sentinels (U+E000, U+E001), split its result on them and
  render each number in a `<bdi>`. If a sentinel is missing or appears more than once, fall back
  to today's plain `label(formatted)` string. `textContent` and the accessible name stay
  byte-identical to today. Label output is data: render as text nodes only.
- Option B (FSI…PDI U+2068/U+2069 wrapping) only if A doesn't fit the 3 kB KPI budget (KPI is
  1.77 kB today). B leaks invisible chars into accessible names and copied text.
- Do not change `formatValue`, `formatRatio` or `changeFrom` (public, plain strings).

#### 4.2 Line and bar charts in RTL

- The ECharts host element (`EChart.tsx`'s div, already `aria-hidden`) gets `dir="ltr"`. The
  sibling screen-reader `DataTable` keeps the page direction.
- Plot geometry same as LTR: line chart x left to right, y labels at the left of the plot; horizontal
  bar categories at the left, value 0 at the left. No label overlaps a point or a bar.
- Strings from data that ECharts draws (series names in legend and tooltip, category labels, axis
  `name`) are each wrapped as a first-strong isolate (FSI U+2068 … PDI U+2069), in all directions.
  Without it, `مبيعات Q1` reads `Q1 مبيعات` in an LTR host. For line charts with a category x-axis,
  the series' x values must match the wrapped category data (wrap both, or use indices).
  Formatted numbers are not wrapped.
- Legend: in RTL at the top inline-start (top-right): `right: 0, align: 'right'`, swatch right of
  its label. In LTR `left: 0` as today. Direction read in `readChartTheme` from the host's parent
  (`getComputedStyle(node.parentElement).direction`).
- Tooltip follows the LTR host; names isolated. Not mirrored.
- Runtime direction switch: add `'dir'` to the `MutationObserver` `attributeFilter` on `<html>`
  and `<body>` in `useThemeVersion`. A `dir` change on an intermediate wrapper is picked up at the
  next option rebuild; say so in a code comment.

#### 4.3 Narrow widths

- The change line wraps (`flex-wrap`); in RTL the comparison wraps to a line starting at the right.
- A `<bdi>` number is never split from its sign or percent. `42 errors` may wrap only at its space.
- Charts at `minSize` 3×3: legend may wrap to two rows; nothing clipped; no sideways page scroll.

### 5. States

Default as above. Hover: chart tooltip as in LTR with isolated names; KPI unchanged. Focus,
loading, empty, error, edit mode: unchanged. Disabled: n/a.

### 6. Keyboard, focus, screen readers

Unchanged keyboard/focus. DOM order already matches reading order; speech identical before and
after. Acceptance: accessible name and text of the change line and value are byte-identical
before and after. No live announcements added or removed. Chart DataTable unchanged.

### 7. Copy

No new or changed strings. Docs sentence for the KPI and chart Storybook docs:
"In a right-to-left page, numbers keep their own direction and charts keep time running left to
right. Pass translated `labels` and a `locale` such as `ar-EG` or `he-IL` to match your app."

### 8. Public API

None new. `ChartTheme` gets an optional `rtl?: boolean` (absent = false = today's legend;
must be optional because `lineChartOption`/`barChartOption` are public and take a `ChartTheme`).
`readChartTheme` sets it. `KpiLabels` types unchanged; JSDoc gains "numbers are shown
direction-isolated". Changeset: patch, `@tileloom/widgets`; note that KPI numbers are wrapped in
`<bdi>` and a host test doing `getByText('vs 1,000 orders')` may need `toHaveTextContent`.
No size budget change allowed (KPI 1.77/3 kB, line 3.6/4 kB, bar 3.23/4 kB).

### 9. Left out

Mirrored plot area (possible later `mirror` option); mirroring the dashboard grid; tooltip
mirroring; deriving `locale` from `lang`; ECharts English month names on the time axis (suggest a
separate roadmap item); canvas renderer; table/list/wizard/filter bar in RTL; bidi of user text in
custom widgets.

### 10. Acceptance criteria

KPI unit (jsdom):

1. `{value:1200, previous:1000}`, en-US: change amount inside a `<bdi>` with text `+20%`; sr-only
   "Up" outside it; the change line's `textContent` unchanged from today.
2. The main value is inside a `<bdi>` within the same `<p>` (no `dir` on the `<p>`).
3. `comparedTo` and `ofTarget` numbers each in a `<bdi>`. A label omitting its argument renders
   unchanged; a label repeating it renders a correct plain string with no error.
4. Accessible name and text of change line and value identical to today's for en-US, ar-EG, he-IL.
5. `formatValue` / `formatRatio` outputs unchanged.

KPI browser (Playwright, new story `Widgets/KPI › Right to left`, en-US labels and ar-EG with Arabic labels): 6. Measured visual order: `+12.2%`, `-1,200`, `42` left of `errors`, `-1,290` after an Arabic label. 7. Arrow right of the amount in RTL, left in LTR. 8. ar-EG and he-IL draw exactly as the plain Intl string. 9. At 2×2 in RTL the change line wraps without separating sign or `%` from digits.

Charts browser (stories `Line chart › Right to left`, `Bar chart › Right to left`, incl. horizontal
bars, Arabic categories and series names, one mixed like `مبيعات Q1`): 10. In RTL every y-axis label lies left of the plot's first x position; horizontal-bar categories
lie left of the bars. 11. The SVG host has `dir="ltr"`; the screen-reader table does not. 12. Legend in RTL ends within 1px of the plot's right edge, swatch right of label; LTR starts left;
no overlap between items. 13. Toggling `document.documentElement.dir` moves the legend without a reload; axes never change side. 14. Latin negative axis values draw `-500`; ar-EG as CLDR intends. 15. `lineChartOption`/`barChartOption` with a theme lacking `rtl` return today's legend options.

Regression: 16. LTR screenshots of KPI, line and bar stories pixel-identical to before. 17. SSR `renderToString` + hydrate with KPI and chart tiles: no mismatch, no console error. 18. `pnpm verify` passes with unchanged size limits, lint, coverage, `pnpm audit`. 19. A new decision in docs/decisions.md (numbers first-strong isolated; chart host LTR and data
strings isolated; plots not mirrored, with the evidence; legend at inline-start). Tick the
ROADMAP item.

## Review findings

### Round 1 (CHANGES REQUIRED)

1. BLOCKING. `packages/widgets/src/kpi.tsx` comparedTo span (~122-124) and ofTarget `<p>` (~135-141):
   Latin-script labels in an RTL page now draw backwards (`$55,210 vs`, `4.1% vs —`,
   `$80,000 of 77%`; origin/main drew `vs $55,210`). A `<bdi>` is a neutral, so after "vs " it
   takes the paragraph's RTL direction. Fix: wrap the whole label output in an outer `<bdi>`
   (first-strong isolate) inside the span / `<p>`; the `<p>` keeps no `dir`. Reviewer verified
   in Chromium that `vs $55,210`, `77% of $80,000`, `$55,210 مقابل`, `$80,000 من 77%` all read
   right and textContent is unchanged. Add a committed RTL visual-order browser check (criteria
   6-9), e.g. in `scripts/examples/smoke.mjs` or a Playwright story test, so this can't regress.
2. BLOCKING. `packages/widgets/src/charts/cartesian.tsx:106` and `docs/decisions.md` (~2099):
   criterion 12 not met; with `right: 0` the RTL legend ends 11px past the plot's right edge
   (grid.right 16 minus legend padding 5). Fix: `right: 11` (grid right minus legend padding)
   or equivalent so the legend ends within 1px of the plot's right edge; update the decision.
3. Non-blocking. `packages/widgets/src/properties.test.tsx:17, :117`: literal invisible U+E000,
   U+E001, U+2068, U+2069, U+200E in source (Trojan Source warning on GitHub). Write them as
   `\uE000` etc. Check all changed files for literal invisible chars.
4. Non-blocking. `.changeset/rtl-kpi-charts.md`: say that `lineChartOption`/`barChartOption` now
   return series names, string categories and the axis name wrapped in FSI…PDI, so a host
   matching series by name (`dispatchAction({ name })`, `legend.selected`) should know.
5. Non-blocking. `cartesian.tsx:106`: RTL legend item order runs left to right, so the first
   series is furthest from the reading start. Reverse the legend `data` in RTL, or note in the
   decision that it is left as is on purpose.
6. Non-blocking. `packages/widgets/src/kpi.stories.tsx:125, :138`: the narrow 2×2 KPI tile is
   clipped (also on origin/main), so the story can't show criterion 9. Use h:3, or file the
   minimum-size clipping as its own roadmap item.
7. Non-blocking. `packages/widgets/src/kpi.test.tsx:97`: `describe('in a right-to-left page')`
   never sets `dir`; rename (e.g. "isolates numbers").
8. Non-blocking. `packages/widgets/README.md`: closing paragraph repeats the KPI and chart bullets
   above it; keep one. After finding 1, update decision 195's "Measured in Chromium" list.

Security: no issues. pnpm verify passed. No public API break.
