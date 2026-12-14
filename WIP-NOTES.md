# WIP: Replace tailwind-merge (31 kB) in tileloom's `cn`

Status: engineer pass 1 done (run 2026-12-14). Blocker: `pnpm size` initial load 13,341 B > 13.25 kB limit (origin/main 13,239). Raising the limit is not allowed. Next: engineer fixes the budget, then review round 1. Review rounds so far: 0.

Design baselines (screenshots, computed-styles.json) were in the session scratchpad and may be gone; a later run can rebuild Storybook from origin/main to compare.

## Design spec

### 1. Problem

A KPI-only Vite app's first file is ~469 kB (144 kB gz); ~30.5 kB min / 9.3 kB gz of it is tailwind-merge (configured with prefix `tl`, so never shared with a host's copy). It only resolves clashing `tl:` classes inside tileloom's own components. End users must see no visual change.

### 2. Public surface

- `cn` is not exported; nothing outside packages/react/src imports it. packages/app has its own classes.
- Dashboard JSON never supplies class names.
- `<Dashboard className>` goes through `cn` (Dashboard.tsx ~663). Plain host classes: unchanged. Host `tl:` classes that clash with the root: today merged, after the change both kept (unsupported anyway: decision 28, precompiled styles.css). Whitespace no longer tidied. Record in decision + changeset. Not breaking.
- `inputClass` text must stay byte-for-byte identical (handed to hosts via FilterBar `inputProps`).

### 3. Approach: `cn` = plain clsx; no clashing pair ever passed

No purpose-built merge (would be a small tailwind-merge copy; initial load has ~11 B headroom).

Clashing call sites today (clsx vs clsx+twMerge):

1. Read-only inputs: `FieldInput.tsx:70` `cn(inputClass, readOnly && 'tl:bg-muted')`, `EditFiltersDialog.tsx:365` `cn(inputClass, fixed && 'tl:bg-muted')`. twMerge drops `tl:bg-transparent`. Without merge `bg-transparent` wins in styles.css → **visible regression** (read-only grey fill lost, e.g. form tile bound inputs story).
2. Primary buttons (6 copies: Dashboard.tsx:776 Save, FormTile.tsx:84 PRIMARY, AddWidgetDialog.tsx:687, DashboardSettingsDialog.tsx:122, EditFiltersDialog.tsx:196): drops `tl:hover:bg-accent tl:hover:text-accent-foreground`. Wins by luck.
3. FilterBar.tsx:362 Reset when `!canReset`, EditFiltersDialog.tsx:180 Add filter when `full`: drops the accent hovers. Luck.
4. EditFiltersDialog `Button` (:222) default `tl:px-2.5 tl:py-1` overridden by Add filter (:180) `px-3 py-1.5`. Luck.
5. AddWidgetDialog.tsx:464 selected option drops `tl:border-border`. Luck.
6. WidgetTile.tsx:129 Remove drops `tl:hover:text-accent-foreground`. Luck.

Fix every one at the call site; each element must end with the same class SET twMerge produces today:

1. In lib/utils.ts: `buttonBase` (buttonClass minus the two accent hovers), `buttonHover = 'tl:hover:bg-accent tl:hover:text-accent-foreground'`, `buttonClass = buttonBase + ' ' + buttonHover` (same classes as today), new internal `primaryButtonClass = buttonBase + ' tl:bg-primary tl:px-3 tl:py-1.5 tl:text-primary-foreground tl:hover:bg-primary tl:hover:text-primary-foreground tl:hover:opacity-90'` replacing the 6 copies.
2. `inputBase` = inputClass minus `tl:bg-transparent`; `inputClass` unchanged. Read-only sites: `cn(inputBase, readOnly ? 'tl:bg-muted' : 'tl:bg-transparent')`. Do NOT use the `read-only:` variant (matches selects in Chromium).
3. Reset / Add filter: `cn(buttonBase, …, canAct ? buttonHover : 'tl:hover:bg-transparent tl:hover:text-inherit')` (keep explicit values; no preflight, host `button:hover` must not show through).
4. Edit filters `Button`: padding and hover become parameters with defaults (`size = 'tl:px-2.5 tl:py-1'`, `hover = buttonHover`); Add filter passes `tl:px-3 tl:py-1.5` and its own hover.
5. Wizard option: `selected ? 'tl:border-foreground/60 tl:bg-accent' : 'tl:border-border'`.
6. Tile Remove: `cn(buttonBase, 'tl:hover:bg-accent tl:size-8 tl:text-muted-foreground tl:hover:text-destructive')`.
7. Dashboard root `cn('tl-root …', className)` unchanged.
8. `cn` doc comment: joins, doesn't merge; never pass two clashing classes.

### 4. Public API: none changes

Same exports, types, props, label keys, styles.css, tokens, structural classes, `inputClass` text, `buttonClass` classes. `tailwind-merge` leaves `dependencies` of packages/react. Patch changeset for @tileloom/react, one line on the unsupported `tl:` className case.

### 5. Size

Host KPI-only first file ~469 → ~438 kB (144 → ~135 kB gz); KPI+line ~478 → ~447 kB. Re-measure with tests/host-bundle and use real numbers. Initial-load size-limit ~13,239 → ~13,195 B: do NOT lower the 13.25 kB limit (±40 B chunk-name swing, decision 168). Lock-in: remove `'tailwind-merge'` from the `ignore` list of the own-code entry in `.size-limit.mjs` (reintroduction would exceed 30 kB). No limit raised.

### 6. Tests

1. tests/host-bundle.test.ts: no `moduleIds` entry matching `/node_modules/tailwind-merge/` for KPI and KPI+line fixtures (like `withECharts`); optionally KPI first file < 450,000 B.
2. tests/build-output.test.ts: no dist .js/.cjs imports/requires tailwind-merge; no published package.json lists it in dependencies/peerDependencies.
3. Lint: `no-restricted-imports` for `tailwind-merge` in packages/*/src/** (tests excepted), message pointing to the decision.
4. lib/utils.test.ts rewrite: `cn` keeps classes in order, drops falsy, host classes untouched; `buttonClass` = buttonBase+buttonHover classes; `primaryButtonClass` has no accent hover; `inputClass` equals the old string exactly.
5. No-clash guard: tailwind-merge as a devDependency only, used in one test that renders view mode, edit mode, Add widget with an option selected, Edit filters with a fixed and a full row, settings, form tile bound and busy, filter bar with Reset unavailable; for every element with `tl:` classes assert the class set equals the twMerge'd set.
6. Call-site tests for rows 1–6 (both branches where relevant). Existing exact-string tests (e.g. FilterBar.test.tsx:236) keep passing.
7. Visual check with Playwright: computed styles identical to origin/main for the states in section 8.

### 7. Docs

- README "What your app downloads": remove the tailwind-merge row; re-measured first-file figures; check the react+core row.
- docs/decisions.md: new decision 198 "tileloom's `cn` joins classes and doesn't merge them" (measured sizes, the clashes and how each was settled, read-only fill named, why no custom merge, Dashboard className note, devDependency-only no-clash test, `.size-limit.mjs` ignore change, left out). Note "Done in decision 198" in decision 196's Left out bullet.
- ROADMAP.md: tick the item with the new size; update the zod/mini line's "about 444 kB" figure.
- Patch changeset for @tileloom/react. No CHANGELOG edit. Don't touch docs/site-plan.md or site docs pages.

### 8. States that must look identical

Form tile bound inputs (read-only fill, the at-risk state); primary default and hover (Create order, Save); invalid field in wizard; form rejected; outlined hover (Cancel); tile Remove hover; selected widget-type option; Reset filters unavailable (opacity 0.5, no hover fill); Edit filters dialog (Add filter 12/6 px, card Remove 10/4 px, fixed field muted); disabled Undo/Redo; focus-visible ring; RTL story; 360 px narrow.

### 9. Left out

Custom merge or a flag; merging host `tl:` classes on the root; lowering budgets; packages/app's own button classes (pre-existing clashes there; follow-up); removing unused `class-variance-authority` dependency (follow-up); any visual redesign.

## Progress

- [x] Design
- [x] Engineer pass 1 (all tests pass, visual diff 0 across 14 states; initial-load budget 91 B over)
- [ ] Review
