/**
 * `@tileloom/core/queries`: lists the requests a dashboard makes, so a host can run them before
 * `<Dashboard>` renders, for example on a server. It's a separate entry point because core's
 * main entry has no room left in its size budget, and because `@tileloom/react` is a client
 * module that a server component can't call into (decision 147).
 */
import { resolveParams } from './bindings';
import { isVariableValue, type Dashboard, type VariableValue } from './dashboard';
import { createDataSourceRegistry, type AnyDataSource } from './data-sources';
import { loadDashboard } from './migrations';
import { executeQuery } from './query';
import type { ShapedResult } from './results';

export interface DashboardQueriesOptions {
  /** The data sources to run, by id. On a server these read your database directly. */
  dataSources: readonly AnyDataSource[];
  /** The same value you pass to `<Dashboard context>`. Default: `{}`. */
  context?: Readonly<Record<string, unknown>>;
  /** The same value you pass to `<Dashboard initialVariables>`. Default: each variable's declared default. */
  initialVariables?: Readonly<Record<string, VariableValue>>;
}

/** One request a dashboard makes, in the shape TanStack Query's `prefetchQuery` takes. */
export interface DashboardQuery {
  /** The key `<Dashboard>` reads this result under. */
  queryKey: readonly ['tileloom', string, Record<string, unknown>];
  /** Runs the data source. Rejects with what `executeQuery` rejects with. */
  queryFn: (context?: { signal?: AbortSignal }) => Promise<ShapedResult>;
  /** The data source this asks, for filtering the list. */
  dataSourceId: string;
}

/** `value` when it's an object, as `context` and `initialVariables` should be, and `{}` if not. */
const record = (value: unknown): Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/**
 * The string TanStack Query files a key under: JSON with the keys of each plain object sorted,
 * written the way its `hashKey` writes it, so two requests are one here exactly when they share
 * a cache entry there. Throws for a key JSON can't hold, such as a BigInt from `context`.
 */
function hashOf(key: unknown): string {
  return JSON.stringify(key, (_, value: unknown) => {
    if (typeof value !== 'object' || value === null) return value;
    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return value;
    const sorted: Record<string, unknown> = {};
    for (const name of Object.keys(value).sort()) {
      sorted[name] = (value as Record<string, unknown>)[name];
    }
    return sorted;
  });
}

/**
 * Lists the requests a dashboard makes, one per data source and set of params, each with the key
 * `<Dashboard>` reads it under. Run them on the server into a TanStack `QueryClient`
 * (`prefetchQuery`) and pass that client's data to the browser, so tiles render with data. Give
 * it the same `context` and `initialVariables` as `<Dashboard>`. Queries whose data source isn't
 * listed, or that wait for a context value or a variable, are left out. An invalid dashboard
 * gives an empty list.
 */
export function dashboardQueries(
  dashboard: Dashboard,
  options: DashboardQueriesOptions,
): DashboardQuery[] {
  const sources = createDataSourceRegistry(options.dataSources);
  // The dashboard, `context` and `initialVariables` are data, often straight from storage or a
  // URL: nothing in them makes this throw.
  const loaded = loadDashboard(dashboard);
  if (!loaded.ok) return [];
  const context = record(options.context);
  const initial = record(options.initialVariables);

  // The value `<Dashboard>` starts each variable with (`variableValues` in @tileloom/react,
  // which a test holds this to): the host's when it fits the declaration, read by own key so a
  // variable named `constructor` finds nothing, and otherwise the declared default.
  const variables = Object.fromEntries(
    (loaded.dashboard.variables ?? []).flatMap((variable): [string, VariableValue][] => {
      const given = Object.hasOwn(initial, variable.name) ? initial[variable.name] : undefined;
      const value = isVariableValue(variable, given)
        ? given
        : (variable.default ?? (variable.type === 'text' ? '' : undefined));
      if (value === undefined) return [];
      return [
        [variable.name, typeof value === 'object' ? { from: value.from, to: value.to } : value],
      ];
    }),
  );

  const queries = new Map<string, DashboardQuery>();
  for (const widget of loaded.dashboard.widgets) {
    for (const { dataSourceId, params } of widget.queries) {
      const source = sources.get(dataSourceId);
      const resolved = resolveParams(params ?? {}, context, variables);
      if (!source || !resolved.ok) continue;
      const queryKey = ['tileloom', dataSourceId, resolved.params] as const;
      let hash: string;
      try {
        hash = hashOf(queryKey);
      } catch {
        // TanStack Query can't file this key either, so there's nothing to fetch ahead.
        continue;
      }
      if (queries.has(hash)) continue;
      queries.set(hash, {
        queryKey,
        queryFn: ({ signal } = {}) => executeQuery({ source, params, context, variables, signal }),
        dataSourceId,
      });
    }
  }
  return [...queries.values()];
}
