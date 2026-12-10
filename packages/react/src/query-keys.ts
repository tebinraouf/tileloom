import type { QueryClient } from '@tanstack/react-query';

/** The start of every query key of one data source. The resolved params follow it. */
export const sourceKey = (dataSourceId: string) => ['tileloom', dataSourceId] as const;

/** Refetches the queries on screen that read one of these data sources, whatever their params. */
export function invalidateDataSources(client: QueryClient, ids: readonly string[]): void {
  for (const id of ids) void client.invalidateQueries({ queryKey: sourceKey(id) });
}
