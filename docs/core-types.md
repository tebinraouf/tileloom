# `@tileloom/core` public API

This is the review copy of everything `@tileloom/core` exports, written for the maintainer
before 0.1.0. The source of truth is `packages/core/src`; each section names its file. Open
questions are at the end.

`core` has no UI code and no runtime dependency besides Zod. Everything here also comes
re-exported from `@tileloom/react`.

## Result shapes (`results.ts`)

A data source returns one of three shapes. Widgets declare which shapes each input accepts.

```ts
type ResultShape = 'scalar' | 'series' | 'table';

interface ScalarResult {
  value: number | string | null; // null = no data
  label?: string;
  unit?: string;
  previous?: number | null; // widgets compute change and percent from this
}

interface TableResult {
  columns: { key: string; label?: string; type: 'string' | 'number' | 'date' | 'boolean' }[];
  rows: Record<string, string | number | boolean | Date | null>[];
}

interface SeriesResult {
  x: { type: 'number' | 'date' | 'string'; label?: string };
  series: {
    key: string;
    label?: string;
    points: [x: number | string | Date, y: number | null][];
  }[];
}

type ShapedResult =
  | { shape: 'scalar'; data: ScalarResult }
  | { shape: 'series'; data: SeriesResult }
  | { shape: 'table'; data: TableResult };
```

Dates can be `Date` objects, ISO strings or epoch milliseconds.

`isEmptyResult(result)` is true for a `null` scalar, a table with no rows, or series with no
non-null point; tiles show an empty state for it.

`validateResult(shape, value)` returns `{ ok: true }` or `{ ok: false, issues: string[] }`. It
checks every cell against its column type, so the React layer only runs it in development.

## Registries (`registry.ts`)

```ts
interface Registry<T> {
  get(id: string): T | undefined;
  has(id: string): boolean;
  list(): readonly T[]; // registration order
  readonly size: number;
}
```

Registries are built once from an array and throw `DuplicateIdError` on a repeated id, or a
`TypeError` on an empty one.

## Data sources (`data-sources.ts`)

```ts
interface DataSourceDefinition<S extends ResultShape, P extends z4.$ZodType> {
  id: string;
  name: string;
  description?: string;
  returns: S;
  paramsSchema?: P; // Zod or Zod Mini
  query(
    params: z4.output<P>,
    ctx: { signal: AbortSignal; context: Record<string, unknown> },
  ): Promise<ResultByShape[S]>;
}
```

- `defineDataSource(def)` infers the param and return types, so returning a table from a
  `scalar` source is a type error.
- `createDataSourceRegistry(sources)`
- `dataSourcesForShapes(registry, shapes)` lists the sources a slot can use.

## Widget types (`widget-types.ts`)

```ts
interface WidgetTypeDefinition<TComponent, TIcon, O extends z4.$ZodType> {
  type: string;
  name: string;
  description?: string;
  icon?: TIcon;
  inputs: Record<string, InputSlot>; // at least one
  optionsSchema?: O;
  component: TComponent;
  defaultSize?: { w: number; h: number };
  minSize?: { w: number; h: number };
}

interface InputSlot {
  label?: string;
  shapes: ResultShape[];
  required?: boolean; // default true
  max?: number; // default 1
}
```

- `createWidgetTypeRegistry(types)` also checks each slot (known shapes, `max` at least 1).
- `acceptedShapes(type)` and `resolveSlot(slot)` (slot with defaults applied).

`core` leaves `TComponent` and `TIcon` open; `@tileloom/react` fixes them to React types.

## Context bindings (`bindings.ts`)

A param is a JSON value or a binding to a key of the host's `context`:

```ts
type ParamValue = JsonValue | { $ctx: string; default?: JsonValue };

bind('customer.id'); // { $ctx: 'customer.id' }
bind('days', 30); // { $ctx: 'days', default: 30 }
```

- `resolveParams(params, context)` returns `{ ok: true, params }` or
  `{ ok: false, missing: string[] }` with every missing path.
- Paths are keys or dot paths. An exact key wins over a path, and only own properties are read.
- `null` is a value; `undefined` or an absent key is missing.
- Only top-level params are bindings. A `$ctx` object nested in an array stays a literal.
- `contextPaths(params)` lists the paths a widget depends on.

## Dashboard JSON (`dashboard.ts`)

```ts
interface Dashboard {
  version: 1;
  title?: string;
  refreshInterval?: number; // seconds, at least 5; the default for widgets without their own
  layout: {
    lg: LayoutItem[];
    md?: LayoutItem[];
    sm?: LayoutItem[];
    xs?: LayoutItem[];
    xxs?: LayoutItem[];
  };
  widgets: WidgetInstance[];
}

interface LayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface WidgetInstance {
  id: string;
  type: string;
  title?: string;
  queries: { slot: string; dataSourceId: string; params?: Params }[];
  options?: Record<string, JsonValue>;
  refreshInterval?: number; // seconds, at least 5
}
```

Unknown fields are kept, at the top level and on widgets.

`validateDashboard(input, { widgetTypes?, dataSources? })` returns
`{ ok: true, dashboard, warnings }` or `{ ok: false, errors, warnings }`. Each issue is
`{ path, message }`, with paths like `widgets[2].queries[0].slot`.

| Errors (dashboard can't render)     | Warnings (one tile is affected)                   |
| ----------------------------------- | ------------------------------------------------- |
| JSON doesn't match the schema       | Unknown widget type or data source                |
| Two widgets share an id             | Query for a slot the type doesn't have            |
| One breakpoint lists a widget twice | Data source shape the slot doesn't accept         |
|                                     | Required slot empty, or more queries than `max`   |
|                                     | `options` fail the type's `optionsSchema`         |
|                                     | Widget missing from `lg`, or layout for no widget |

`createDashboard(title?)` returns an empty v1 dashboard.

## Migrations (`migrations.ts`)

```ts
interface Migration {
  from: number; // upgrades version `from` to `from + 1`
  migrate(dashboard: Record<string, unknown>): Record<string, unknown>;
}
```

- `migrateDashboard(input, { migrations?, targetVersion? })` upgrades one step at a time on a
  copy. It throws `DashboardVersionError` for a missing or invalid version, a missing step, or
  a dashboard newer than this tileloom.
- `loadDashboard(input, options)` migrates and validates in one call and reports version
  problems as errors. This is what most apps call on load.
- `MIGRATIONS` is empty while the format is at version 1.

## Running a query (`query.ts`)

```ts
executeQuery({ source, params?, context?, signal?, validate? }): Promise<ShapedResult>
```

It resolves bindings, validates params against `paramsSchema` (schema defaults apply), calls
`query` with the signal and context, and tags the result with its shape. Errors:

- `MissingContextError` (`missing: string[]`): a binding has no value and no default.
- `InvalidParamsError` (`dataSourceId`, `issues`): params fail the schema.
- `InvalidResultError` (`dataSourceId`, `issues`): only with `validate: true`.
- Anything the data source throws passes through unchanged.

## Layout (`layout.ts`)

- `GRID_COLUMNS`: `{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }`
- `layoutForBreakpoint(layout, bp)`: the stored layout, or one derived from `lg`.
- `deriveLayout(lg, cols)`: scales widths down (at least `MIN_DERIVED_WIDTH`, 2 columns),
  keeps reading order and, on 6+ columns, each tile's column. Never overlaps.
- `findFreeSpot(items, size, cols?, fromRow?)`: first free position, top to bottom, left to
  right.
- `addToLayout(layout, id, size?)` and `removeFromLayout(layout, id)` update every stored
  breakpoint and return a new object.

## Editing (`edit.ts`)

Pure functions that return a new dashboard and leave the one passed in alone. They don't
validate; run `validateDashboard` on the result if the input came from outside.

- `updateLayout(dashboard, breakpoint, items)`: stores a breakpoint's layout after a move or
  resize.
- `addWidget(dashboard, widget, size?)`, `replaceWidget(dashboard, id, widget)` and
  `removeWidget(dashboard, id)`.
- `nextWidgetId(dashboard, type)`: an id no widget in the dashboard uses yet.
- `updateDashboardSettings(dashboard, settings)`: sets `title` and `refreshInterval`
  (`DashboardSettings`). A key that is present replaces the field; `undefined`, or a title that
  is empty after trimming, removes the key. A key that is absent leaves the field alone.

```ts
const next = updateDashboardSettings(saved, { title: 'Q3 review', refreshInterval: undefined });
```

## Open questions

1. **Options are JSON only.** `options` is `Record<string, JsonValue>` so the dashboard stays
   plain JSON. A widget that wants a `Date` option has to store a string. That seems right, but
   say if you'd rather allow anything the schema accepts.
2. **Bindings are top level only.** `{ range: { from: bind('from') } }` won't resolve. Nested
   bindings are easy to add later without changing the format.
3. **Warnings never block rendering.** An unknown widget type renders as a placeholder rather
   than failing the dashboard. Apps that want strictness can treat `warnings.length > 0` as a
   failure.
4. **`refreshInterval` minimum is 5 seconds.** Lower values are rejected as an error, not
   clamped, on a widget and on the dashboard.
