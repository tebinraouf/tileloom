# Design decisions (pre-0.1.0)

Captured from the initial grill-me session, 2026-12-09.

## Identity

1. **Packages:** `@tileloom/core`, `@tileloom/react`, `@tileloom/widgets`. The npm org `tileloom` must be created before publishing.
2. **License:** MIT, `Copyright (c) 2026 tileloom contributors`.

## Scope

3. **Framework-agnostic** means `core` has zero framework dependencies; only the React adapter ships in 0.1.0.
4. **React:** peer `^18.2 || ^19`.

## Data contract

5. **Result shapes:**
   - `scalar = { value, label?, unit?, delta? }`
   - `table = { columns: [{ key, label, type: 'string'|'number'|'date'|'boolean' }], rows }`
   - `series = { x: { key, type }, series: [{ key, label, points: [x, y][] }] }`
6. **Multiple data sources per widget from v1.** Widget types declare named input slots,
   e.g. `inputs: { primary: { shapes: ['series'], required: true }, compare: { shapes: ['series'], max: 3 } }`.
   Saved as `widgets[].queries: [{ slot, dataSourceId, params }]`. The wizard asks for a source per slot.
7. **Unknown widget type / data source in saved JSON:** render a placeholder tile and keep the JSON untouched.

## Context bindings

8. **Syntax:** a param is a literal or `{ "$ctx": "customerId", "default"?: ... }` (whole-value, typed). No string templates or expressions.
9. **Discovery:** `<Dashboard contextSchema={zod}>` declares bindable keys. The wizard offers "bind to context" per param, filtered by type.
10. **Dashboard-level filters:** deferred to 0.2. Bindings resolve from one merged scope (host context now, dashboard variables later) so this lands without a schema break.

## Layout

11. **Breakpoints:** author `lg`; smaller breakpoints are derived unless edited at that size, then stored as overrides.

## Runtime

12. **Saving:** edit mode has Save/Cancel → `onSave(dashboard)`; optional `onChange(draft)` on every edit; Cancel reverts.
13. **Mode:** controlled `mode` + `onModeChange`; a default toolbar with an Edit button, hideable via `canEdit={false}` or replaceable via a slot.
14. **TanStack Query:** optional `queryClient` prop; otherwise an isolated internal client. The host's provider is never read implicitly.

## UX

15. **Accessibility:** keyboard-accessible wizard and chrome, plus arrow-key move / shift+arrow resize of the focused tile with live-region announcements.
16. **Strings:** English defaults through one overridable `labels` prop; no i18n dependency.
17. **Styling:** built with shadcn components (Radix + Tailwind v4) internally, with a `tl:` class prefix and `--tl-*` CSS variables; ships a precompiled `@tileloom/react/styles.css`. Hosts don't need Tailwind. Light/dark via `data-theme` or `prefers-color-scheme`.
18. **Charts:** ECharts, tree-shaken (`echarts/core` + only the needed charts).

## Docs

19. README quickstart + Storybook MDX for API and guides; Storybook and the playground deploy to GitHub Pages.

## Integration (revised 2026-12-09)

20. **Easy integration is a top-level goal.** Consumer setup is `pnpm add @tileloom/react` (+ optional `@tileloom/widgets`), one CSS import, register sources, render `<Dashboard>`.
    `@tileloom/react` re-exports everything from `@tileloom/core`, so most consumers install one package.
21. **Only `react` and `react-dom` are peerDependencies.** react-grid-layout, TanStack, zod, Radix and ECharts are regular dependencies. (Supersedes the original "RGL as peer" rule.)
22. **TanStack everywhere it fits:**
    - Query: widget data fetching.
    - Table: table widget.
    - Form: the wizard's auto-generated config/param forms (zod via Standard Schema).
    - Virtual: long tables and lists.
    - Store: editor state (draft dashboard, selection, undo).
    - Pacer: debouncing `onChange` autosave and resize-driven chart redraws.
    - Router: playground app only (a library must not take over the host's routing).
23. **shadcn + Tailwind v4** for all UI (see decision 17).
