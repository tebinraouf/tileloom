# tileloom

An embeddable dashboard builder for React. Users add widgets, pick a data source, configure
them and drag them around a grid. Your app supplies the data sources and decides where
dashboards are saved; tileloom never fetches or stores anything itself.

> Status: in development, nothing published yet. The quickstart will land with 0.1.0.

## Packages

| Package             | What it is                                                          |
| ------------------- | ------------------------------------------------------------------- |
| `@tileloom/core`    | Types, registries, schema validation, migrations, context bindings. |
| `@tileloom/react`   | `<Dashboard>`, the grid, the add-widget wizard and widget chrome.   |
| `@tileloom/widgets` | Optional built-in widgets: KPI card, line, bar, table, list.        |

Design decisions are recorded in [docs/decisions.md](docs/decisions.md).

## License

[MIT](LICENSE)
