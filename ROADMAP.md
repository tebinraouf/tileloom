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

Worked through top to bottom. Each finished item ships in its own release.

- [x] Property-based tests with fast-check for core: dashboard validation and migrations,
      layout placement, context bindings (OpenSSF Scorecard counts these as fuzzing)
- [ ] Attach the packed tarballs to each GitHub Release with SLSA build provenance
      (`actions/attest-build-provenance`), so Scorecard's Signed-Releases check passes
- [ ] Set the dashboard title and refresh interval from edit mode
- [ ] Duplicate a widget in edit mode
- [ ] Tile minimum and maximum sizes per widget type
- [ ] Pie and donut chart widget
- [ ] Dashboard-level filters: variables the viewer changes, resolved alongside host context
- [ ] Copy and paste widgets between dashboards as JSON
- [ ] Area and scatter chart options

## Later

- Adapters for other frameworks, built on `@tileloom/core`
- Export a dashboard as an image or PDF
