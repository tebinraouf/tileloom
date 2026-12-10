import { skipToken, useQueries } from '@tanstack/react-query';
import {
  executeQuery,
  resolveParams,
  type ShapedResult,
  type WidgetInstance,
} from '@tileloom/core';
import { useDashboardContext } from './dashboard-context';
import { isDev } from './dev';

export interface QueryFailure {
  slot: string;
  dataSourceId: string;
  error: unknown;
}

export type WidgetDataState =
  | { status: 'loading' }
  | { status: 'waiting'; missing: string[] }
  | { status: 'error'; failures: QueryFailure[] }
  | { status: 'success'; data: Record<string, ShapedResult[]>; isRefreshing: boolean };

export type WidgetData = WidgetDataState & {
  /** Re-runs every query of the widget. */
  refetch: () => void;
};

/** The longest delay a browser timer takes. A longer one overflows and fires straight away. */
const MAX_TIMER_DELAY_MS = 2_147_483_647;

export class UnknownDataSourceError extends Error {
  constructor(readonly dataSourceId: string) {
    super(`The data source "${dataSourceId}" isn't registered.`);
    this.name = 'UnknownDataSourceError';
  }
}

/**
 * Runs a widget's queries on TanStack Query. Each query is cached under its data source id and
 * its params after context and variable bindings resolve, so two widgets asking for the same
 * thing share one request, and a context change only refetches the queries that depend on it.
 */
export function useWidgetData(widget: WidgetInstance): WidgetData {
  const { dataSources, context, variables, variableDefinitions, refreshInterval } =
    useDashboardContext();
  // The widget's own interval wins over the dashboard's.
  const interval = widget.refreshInterval ?? refreshInterval;

  const plans = widget.queries.map((query) => {
    const source = dataSources.get(query.dataSourceId);
    const resolved = resolveParams(query.params ?? {}, context, variables);
    return { query, source, resolved };
  });

  const results = useQueries({
    queries: plans.map(({ query, source, resolved }) => ({
      queryKey: ['tileloom', query.dataSourceId, resolved.ok ? resolved.params : null] as const,
      queryFn:
        source && resolved.ok
          ? ({ signal }: { signal: AbortSignal }) =>
              executeQuery({
                source,
                params: query.params,
                context,
                variables,
                signal,
                validate: isDev,
              })
          : skipToken,
      refetchInterval: interval ? Math.min(interval * 1000, MAX_TIMER_DELAY_MS) : false,
    })),
  });

  const refetch = () => {
    for (const result of results) void result.refetch();
  };

  // Context paths first, then each variable by the label a viewer knows it by.
  const labelOf = (name: string) =>
    variableDefinitions?.find((variable) => variable.name === name)?.label ?? name;
  const waiting = plans.flatMap(({ resolved }) => (resolved.ok ? [] : [resolved]));
  const missing = [
    ...new Set([
      ...waiting.flatMap((result) => result.missing),
      ...waiting.flatMap((result) => result.missingVariables.map(labelOf)),
    ]),
  ];
  if (missing.length > 0) return { status: 'waiting', missing, refetch };

  const failures: QueryFailure[] = [];
  plans.forEach(({ query, source }, index) => {
    const error = source ? results[index]?.error : new UnknownDataSourceError(query.dataSourceId);
    if (error) failures.push({ slot: query.slot, dataSourceId: query.dataSourceId, error });
  });
  if (failures.length > 0) return { status: 'error', failures, refetch };

  if (results.some((result) => result.data === undefined)) return { status: 'loading', refetch };

  const data: Record<string, ShapedResult[]> = {};
  plans.forEach(({ query }, index) => {
    (data[query.slot] ??= []).push(results[index]!.data as ShapedResult);
  });
  return {
    status: 'success',
    data,
    isRefreshing: results.some((result) => result.isFetching),
    refetch,
  };
}
