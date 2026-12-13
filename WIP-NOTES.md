# WIP: host text-align and md grid gap

Roadmap item: "In a new Vite app the dashboard looks broken until the starter stylesheet is
removed: the starter's `#root { text-align: center }` centers tile titles, values and the
wizard's text, and the grid stops short of the Edit button's right edge."

Status: review round 2 PASSED (2026-12-13). Next: squash to main.

Engineer round 2: `tl:text-start` moved from `<thead>` to each `<th>` in pages.tsx; AppView test
and `apps/crm/smoke.mjs` assert it; ROADMAP item text restored with a short summary. Note: the
CRM smoke viewer step is flaky locally on origin/main too (port 3170 refused).

Engineer round 1 notes: core (with zod/mini) at 11989/12000 B after reusing `rowSpot` in
`findFreeSpot` to offset the fix; full-row property narrowed to lg tiles at least
`ceil(2·12/cols)` wide (MIN_DERIVED_WIDTH makes the general claim false); browser check added to
`scripts/examples/smoke.mjs`.

## Design spec

Two causes:

1. Centred text: tileloom never sets `text-align`, so everything inherits the host's.
2. Grid short of the Edit button: a rounding bug in `deriveLayout` (packages/core/src/layout.ts).
   It shrinks width with `Math.floor(item.w * ratio)` and places at `Math.round(item.x * ratio)`.
   Try-it layout (4 + 8 of 12) at `md` (10 cols) gives 0–3 and 3–9, so column 10 is empty; three
   equal tiles give 0–3, 3–6, 7–10. Happens with no host CSS when the dashboard is 997–1200px
   wide; the Vite 9 starter's `#root{width:1126px}` puts every fresh app in that range.

### A. CSS rule (packages/react/src/styles/tileloom.css, inside `@layer base`)

```css
/* tileloom's own text starts at the reading edge, whatever the page around it aligns. */
:where(.tl-root) {
  text-align: start;
}
```

Root only (not `*`), so `tl:text-center` children still centre. Zero specificity in `base`, so
utilities and widget classes win and a host can still override with `.tl-root{text-align:…}`.
Dialogs and the server-rendered grid sit inside `.tl-root`. `start` follows direction (RTL ok).

### B. Stays as it is

Buttons centred; Message.tsx loading/error/empty/waiting `tl:text-center`; empty-dashboard
`<p class="tl:text-center">`; KPI value/label start (already default); numeric table columns
`tl:text-right`; chart's visually hidden data table.

### C. RTL correction

`packages/widgets/src/table.tsx` text-column header `tl:text-left` → `tl:text-start`;
`packages/app/src/react/pages.tsx` `thead tl:text-left` → `tl:text-start`.

### D. deriveLayout fix (packages/core)

For grids of 6+ columns: `x = round(lg.x·r)`, `w = clamp(round((lg.x+lg.w)·r) − x, minWidth, cols)`.
Grids under 6 columns keep `floor` (phone layouts unchanged). Placement code unchanged (never
overlap). Saved per-breakpoint overrides untouched; SSR uses the same function. Add a line to the
decision 21 notes in docs/decisions.md.

### States

Default changes. Hover/focus/disabled: none. Loading/waiting/error/empty tile and empty dashboard:
still centred. Toolbar save-failed alert, "Unsaved changes", wizard validation messages, Edit
filters hints: start-aligned. Dragging/resizing: md grid fills full width.

### Keyboard / a11y

No change. Arrow-key move/resize at md can now reach the last column; announcements report the
real cell.

### Copy

No new labels. Docs pages (apps/playground/src/docs/pages/TryItPage.tsx, VitePage.tsx) are owned
by the docs agent — leave them; note in the report that their "center all text" sentence is now
out of date.

### Narrow / RTL

At 420px the title sits at the start edge; grid unchanged (xxs). RTL: toolbar, titles, KPI,
dialogs right-align; table text headers match cells; numbers physically right; grid LTR.

### Public API

None. No props, classes or tokens. `deriveLayout`/`layoutForBreakpoint` signatures unchanged; only
output at 6+ cols changes. Changeset: custom widgets that relied on inheriting the page's
alignment now start-align and should set `text-align` themselves if they want otherwise.

### Size

styles.css 4.05/12 kB fine. core 5.58/6 kB fine. `core (with zod/mini)` 11.96/12 kB — only ~40 B
headroom. If it fails, find an offsetting saving in core or split D out to its own roadmap item.
Never raise the limit.

### Tests

- packages/react/src/styles/styles.test.ts: `:where(.tl-root)` in layer base declares
  `text-align:start`; no tileloom rule sets text-align on `*`; `.tl\:text-start` generated.
- Real browser (scripts/examples/smoke.mjs or an equivalent Playwright test): inject
  `body{text-align:center}`; tile h3, KPI value, dashboard h2, wizard heading and first radio
  label compute to `start`. jsdom won't prove it.
- packages/core/src/layout.test.ts: Try-it lg at 10 cols → 0–3, 3–10; three equal → 0–3, 3–7,
  7–10. fast-check property: cols ≥ 6, if lg row 0 covers 0–12 with no gaps, derived row 0 covers
  0–cols; never-overlap still holds; <6 cols unchanged.
- Storybook (packages/react/src/Dashboard.stories.tsx): `HostCentersText` (wrapper
  `textAlign:center`, edit mode), `HostCentersTextRtl` (dir="rtl"), a 1126px-wide story showing
  the md grid reaching the toolbar edge.

### Left out

Unlayered host element rules (`h2{}`, `button{}`) overriding layered utilities — its own roadmap
item. Other inherited text properties. Shrink-to-fit under `body{display:flex}`. RTL grid and
numeric mirroring. Any new prop or token.

## Review findings

### Round 1: CHANGES REQUIRED

1. Blocking. `packages/app/src/react/pages.tsx:92`: `tl:text-start` on `<thead>` makes every
   `<th>` centre (the UA centres a `th` whose parent's text-align is the initial value, and
   `start` is the initial value). Fix: remove the class from `<thead>` and put `tl:text-start` on
   each `<th>`, as `packages/widgets/src/table.tsx` does. Ideally add a browser assertion on an
   app table header's computed text-align.
2. Non-blocking. core (with zod/mini) at 11.99/12 kB, about 10 B headroom; note it for the next
   core change. Never raise the limit.
3. Non-blocking. Docs pages owned by the docs agent are now out of date: TryItPage.tsx:116-117,
   VitePage.tsx:143 and :362. Report to the owner/docs agent; do not edit.
4. Non-blocking. ROADMAP.md item reword dropped the provenance ("found while following the docs'
   Try it now page in a fresh `npm create vite` project") and is one long sentence. Keep the
   original finding and add a short summary.

### Round 2: PASS

Non-blocking: no regression test for the widgets table `tl:text-start` header; the left-out
"unlayered host element rules" follow-up is not on the ROADMAP (added in the main commit); docs
pages still say the starter centres all text (docs agent).

DONE: merged to main as c4d484d. Branch deletion is refused from the cloud session; delete this branch.
