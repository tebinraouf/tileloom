# `@tileloom/core` public API

This is the review copy of everything `@tileloom/core` exports, written for the maintainer
before 0.1.0. The source of truth is `packages/core/src`; each section names its file. Open
questions are at the end.

`core` has no UI code and no runtime dependency besides Zod. Everything here also comes
re-exported from `@tileloom/react`, except `@tileloom/core/queries`. In core itself, actions are
only at `@tileloom/core/actions`.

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
  `inputs` may be `{}` for a type that reads no data, such as the form tile.
- `acceptedShapes(type)` and `resolveSlot(slot)` (slot with defaults applied).

`core` leaves `TComponent` and `TIcon` open; `@tileloom/react` fixes them to React types.

## Bindings (`bindings.ts`)

A param is a JSON value, a binding to a key of the host's `context`, or a binding to a dashboard
variable:

```ts
type ParamValue =
  | JsonValue
  | { $ctx: string; default?: JsonValue } // ContextBinding
  | { $var: string; default?: JsonValue }; // VariableBinding

bind('customer.id'); // { $ctx: 'customer.id' }
bind('days', 30); // { $ctx: 'days', default: 30 }
bindVariable('region'); // { $var: 'region' }
bindVariable('period.from', null); // { $var: 'period.from', default: null }
```

- `resolveParams(params, context, variables?)` returns `{ ok: true, params }` or
  `{ ok: false, missing: string[], missingVariables: string[] }`: every missing context path,
  and the name of every variable without a value. `variables` is an object of values by name
  and defaults to `{}`.
- `$ctx` reads `context` only and `$var` reads `variables` only, also when a name is in both.
- `$var` is a variable name, or `name.from` / `name.to` for one end of a date range. A missing
  `period.from` is reported as `period`.
- Paths are keys or dot paths. An exact key wins over a path, and only own properties are read.
- `null` is a value; `undefined` or an absent key is missing.
- Only top-level params are bindings. A `$ctx` or `$var` object nested in an array stays a
  literal, and so does an object with both keys or with any other key.
- `isContextBinding(value)` and `isVariableBinding(value)` tell them apart.
- `contextPaths(params)` lists the context paths a widget depends on. It ignores `$var`.

## Dashboard JSON (`dashboard.ts`)

```ts
interface Dashboard {
  version: 1 | 2; // 2 is current; 1 is in the type so existing code compiles, and is upgraded on load
  title?: string;
  variables?: DashboardVariable[]; // 50 at most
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

Unknown fields are kept, at the top level, on widgets, on variables and on select options.

```ts
type DashboardVariable = { name: string; label?: string } & (
  | { type: 'text'; default?: string }
  | { type: 'number'; default?: number }
  | { type: 'select'; options: { value: string; label?: string }[]; default?: string }
  | { type: 'dateRange'; default?: DateRange }
);

interface DateRange {
  from: string; // 'YYYY-MM-DD', inclusive
  to: string; // 'YYYY-MM-DD', inclusive, not before `from`
}

type VariableValue = string | number | DateRange;
```

- `name` starts with a letter, then letters, digits or underscores, 64 characters at most, and
  is unique in the dashboard.
- A select takes 1 to 200 options with unique, non-empty values, and its default is one of them.
- `variableDefaults(variables?)` returns the starting values by name: each default, `''` for a
  text variable without one, and nothing for the others.
- `isVariableValue(variable, value)` is true when `value` is one the variable can hold, which
  is also what its `default` may be: a string for text, a finite number for a number, an
  option's `value` for a select, and for a date range an object with its own `from` and `to`,
  both real `YYYY-MM-DD` dates, `from` on or before `to`. Nothing is converted. `<Dashboard>`
  uses it to check `initialVariables` and what a viewer types into the filter bar.

`validateDashboard(input, { widgetTypes?, dataSources? })` returns
`{ ok: true, dashboard, warnings }` or `{ ok: false, errors, warnings }`. Each issue is
`{ path, message }`, with paths like `widgets[2].queries[0].slot`.

| Errors (dashboard can't render)     | Warnings (one tile is affected)                        |
| ----------------------------------- | ------------------------------------------------------ |
| JSON doesn't match the schema       | Unknown widget type or data source                     |
| Two widgets share an id             | Query for a slot the type doesn't have                 |
| One breakpoint lists a widget twice | Data source shape the slot doesn't accept              |
| A variable is declared wrongly      | Required slot empty, or more queries than `max`        |
| A version older than the current    | `options` fail the type's `optionsSchema`              |
|                                     | Widget missing from `lg`, or layout for no widget      |
|                                     | `$var` names an undeclared variable or a part it lacks |

A wrong variable declaration is a bad or repeated name, a default of the wrong type, a select
without valid options, or more than 50 variables. The `$var` warnings need no registries.
`validateDashboard` checks the current version only: given a version 1 dashboard, its error says
to use `loadDashboard`, which upgrades first.

`createDashboard(title?)` returns an empty dashboard of the current version, with no
`variables` key.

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
- `MIGRATIONS` has one step, from version 1 to 2. Version 2 added `variables` and `$var` and
  changed nothing else, so the step returns the dashboard as it is and only the version changes.

## Running a query (`query.ts`)

```ts
executeQuery({ source, params?, context?, variables?, signal?, validate? }): Promise<ShapedResult>
```

It resolves context and variable bindings, validates params against `paramsSchema` (schema defaults apply), calls
`query` with the signal and context, and tags the result with its shape. Errors:

- `MissingContextError` (`missing: string[]`): a context binding has no value and no default.
- `MissingVariableError` (`missing: string[]`): the same for a variable binding. When both
  kinds are missing, `MissingContextError` is the one thrown.
- `InvalidParamsError` (`dataSourceId`, `issues`): params fail the schema.
- `InvalidResultError` (`dataSourceId`, `issues`): only with `validate: true`.
- Anything the data source throws passes through unchanged.

## Actions (`actions.ts`)

Exported from `@tileloom/core/actions`, not from `@tileloom/core` (decision 65).
`@tileloom/react` re-exports them.

```ts
interface ActionDefinition<I extends z4.$ZodType, R> {
  id: string;
  name: string;
  description?: string;
  inputSchema?: I; // Zod or Zod Mini
  invalidates?: readonly string[]; // data source ids, default none
  confirm?: boolean | string; // default false
  run(
    input: z4.output<I>,
    ctx: { signal: AbortSignal; context: Record<string, unknown> },
  ): Promise<R>;
}

type ActionOutcome<R> =
  | { status: 'success'; data: R; invalidates: readonly string[] }
  | { status: 'invalid'; formErrors: string[]; fieldErrors: Record<string, string[]> }
  | { status: 'rejected'; formErrors: string[]; fieldErrors: Record<string, string[]> }
  | { status: 'error'; error: unknown }
  | { status: 'aborted' };
```

- `defineAction(def)` infers `run`'s input from `inputSchema`.
- `createActionRegistry(actions)` returns a `Registry`. Besides the id checks it throws a
  `TypeError` for a missing `run` or an `invalidates` that isn't an array of non-empty strings.
  The `DuplicateIdError` it throws is this entry point's own copy of the class, so check
  `error.name`.
- `runAction({ action, input?, context?, signal? })` resolves to an `ActionOutcome` and never
  rejects. Input is parsed with `inputSchema` first: a failure is `invalid` and `run` isn't
  called. Without a schema `run` gets `{}`. If the signal is already aborted, `run` isn't called
  either. Called without options or without an action it resolves to `error`. `success` carries
  a copy of `invalidates`.
- `ActionError(message, fieldErrors?)`: thrown from `run`, it becomes `rejected`. `fieldErrors`
  maps a field to a message or a list of them. It is matched by `name`, not `instanceof`.
- `fieldErrors` keys are dot paths (`address.city`). Issues with no path go to `formErrors`.
- Core carries `invalidates` and `confirm` and acts on neither. Refetching, asking first and
  not running in edit mode belong to the React layer.

## Layout (`layout.ts`)

- `GRID_COLUMNS`: `{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }`
- `layoutForBreakpoint(layout, bp)`: the stored layout, or one derived from `lg`.
- `deriveLayout(lg, cols)`: scales widths down (at least `MIN_DERIVED_WIDTH`, 2 columns),
  keeps reading order and, on 6+ columns, each tile's column. Never overlaps.
- `findFreeSpot(items, size, cols?, fromRow?)`: first free position, top to bottom, left to
  right.
- `addToLayout(layout, id, size?)` and `removeFromLayout(layout, id)` update every stored
  breakpoint and return a new object.

## A dashboard's queries (`queries.ts`)

Exported from `@tileloom/core/queries` only (decision 147). `@tileloom/react` does not re-export
it: that package is a client module, and this function is for server code.

```ts
interface DashboardQueriesOptions {
  dataSources: readonly AnyDataSource[];
  context?: Readonly<Record<string, unknown>>; // default {}
  initialVariables?: Readonly<Record<string, VariableValue>>; // default: the declared defaults
}

interface DashboardQuery {
  queryKey: readonly ['tileloom', string, Record<string, unknown>];
  queryFn: (context?: { signal?: AbortSignal }) => Promise<ShapedResult>;
  dataSourceId: string;
}

function dashboardQueries(dashboard: Dashboard, options: DashboardQueriesOptions): DashboardQuery[];
```

- One entry per distinct request, in widget order, in the shape TanStack Query's `prefetchQuery`
  takes. `queryKey` is the key `<Dashboard>` reads the result under: the data source id and the
  params after bindings resolve, before `paramsSchema` fills its defaults.
- The dashboard goes through `loadDashboard` first. An invalid one gives `[]`.
- Left out: a query whose data source isn't in `dataSources`, one with a binding that has no
  value yet, and one whose params can't be written as JSON.
- Nothing in the dashboard, `context` or `initialVariables` makes it throw. `initialVariables` is
  read as the `<Dashboard>` prop is: own keys only, and a value that doesn't fit its variable
  falls back to the declared default.
- `queryFn` is `executeQuery` without result validation, and rejects with its errors.
- Widget types aren't known here, so a widget of an unregistered type has its queries listed
  although the browser never runs them.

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
