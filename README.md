# tileloom

[![CI](https://github.com/tebinraouf/tileloom/actions/workflows/ci.yml/badge.svg)](https://github.com/tebinraouf/tileloom/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/tebinraouf/tileloom/badge)](https://scorecard.dev/viewer/?uri=github.com/tebinraouf/tileloom)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

An embeddable dashboard builder for React apps. Your users click "Add widget", pick a widget
type and a data source, configure it, and drag it into place on a grid.

Your app stays in charge of data and storage. You register the data sources and decide where
dashboards are saved; tileloom never makes a network request or writes to storage itself.

> **Status:** in development. Nothing is published to npm yet. See the [roadmap](ROADMAP.md)
> for what's done and what's next.

## Goals

These are the design goals for 0.1.0. The [roadmap](ROADMAP.md) tracks which are built.

- Widget parameters can be bound to values from the host page, such as the customer being
  viewed, so one saved dashboard works for every customer.
- A data source is an object with a `query` function, so REST, GraphQL, SQL behind an API and
  in-memory arrays all plug in the same way.
- Dashboards are saved as plain JSON with a schema version and a migration helper. Store them
  wherever you like.
- No theme of its own: the dashboard takes on your page's colors, font and light or dark mode.
  Set `--tl-*` CSS variables to adjust it, or import the shadcn preset to reuse your shadcn
  tokens. The stylesheet only applies inside the dashboard, and your app doesn't need Tailwind.
- Bundle size is checked on every pull request, and edit-mode code and charts load only when
  they're used.

## Packages

| Package             | What it is                                                          |
| ------------------- | ------------------------------------------------------------------- |
| `@tileloom/core`    | Types, registries, schema validation, migrations, context bindings. |
| `@tileloom/react`   | `<Dashboard>`, the grid, the add-widget wizard and widget chrome.   |
| `@tileloom/widgets` | Optional built-in widgets: KPI card, line, bar, table, list.        |

Most apps install `@tileloom/react` (it re-exports `core`) and, optionally, `@tileloom/widgets`.
The only peer dependencies are `react` and `react-dom` (18.2 or 19).

## Built with

tileloom is a thin layer over some excellent open-source libraries. They're installed
automatically as dependencies, and each is worth a look on its own.

| Library                                                                     | Used for                                          | In        |
| --------------------------------------------------------------------------- | ------------------------------------------------- | --------- |
| [TanStack Query](https://tanstack.com/query)                                | Fetching, caching and refreshing widget data      | `react`   |
| [TanStack Form](https://tanstack.com/form)                                  | The wizard's generated configuration forms        | `react`   |
| [TanStack Store](https://tanstack.com/store)                                | Editor state: draft dashboard, selection, undo    | `react`   |
| [TanStack Pacer](https://tanstack.com/pacer)                                | Debouncing autosave and chart redraws             | `react`   |
| [TanStack Table](https://tanstack.com/table)                                | The table widget                                  | `widgets` |
| [TanStack Virtual](https://tanstack.com/virtual)                            | Rendering long tables and lists                   | `widgets` |
| [react-grid-layout](https://github.com/react-grid-layout/react-grid-layout) | Draggable, resizable, responsive grid             | `react`   |
| [Zod](https://zod.dev)                                                      | Schemas for dashboards, params and widget options | `core`    |
| [shadcn/ui](https://ui.shadcn.com)                                          | UI components for the wizard and widget chrome    | `react`   |
| [Tailwind CSS](https://tailwindcss.com)                                     | Styling, compiled to one CSS file at build time   | `react`   |
| [Apache ECharts](https://echarts.apache.org)                                | Line and bar charts                               | `widgets` |
| [Lucide](https://lucide.dev)                                                | Icons                                             | `react`   |

Development tooling: [pnpm](https://pnpm.io), [TypeScript](https://www.typescriptlang.org),
[tsup](https://tsup.egoist.dev), [Vitest](https://vitest.dev),
[Testing Library](https://testing-library.com), [Vite](https://vite.dev),
[TanStack Router](https://tanstack.com/router) (playground),
[Storybook](https://storybook.js.org), [Changesets](https://github.com/changesets/changesets),
[size-limit](https://github.com/ai/size-limit), [publint](https://publint.dev) and
[Are the Types Wrong?](https://arethetypeswrong.github.io).

## Documentation

- [Website with live demos](https://tebinraouf.github.io/tileloom/)
- [Storybook](https://tebinraouf.github.io/tileloom/storybook/)
- [Roadmap](ROADMAP.md)
- [Design decisions](docs/decisions.md)
- [Core API overview](docs/core-types.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

A quickstart and API reference will be added before 0.1.0, once the API is settled.

## Changelog

Each package has a `CHANGELOG.md`, generated from changesets on every release, and each release
is published on the [GitHub Releases](https://github.com/tebinraouf/tileloom/releases) page.

## License

[MIT](LICENSE)
