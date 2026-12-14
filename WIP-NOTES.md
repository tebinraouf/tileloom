# WIP: right-to-left KPI change line and chart axes

Roadmap item (ROADMAP.md, Next): "In a right-to-left page (`dir="rtl"`) the KPI tile's change line
reads "7.4%+ ↑" because the sign and arrow are reordered by the bidi algorithm, and the line
chart's first y-axis label overlaps the first data point..."

## Status

- [x] Design spec (below), run of 2026-12-14 06:05 UTC
- [x] Engineer (built to spec; pnpm verify passes; deviations: RTL legend at right: 0 keeps ECharts 5px padding, bdi has tl:inline for decision 194, only string bar categories isolated)
- [ ] Review round 1

Review rounds used: 0 of 3.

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

(none yet)
