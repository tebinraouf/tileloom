// On the server, once per request.
import { dehydrate, QueryClient, type DehydratedState } from '@tanstack/react-query';
import type { AnyDataSource, Dashboard } from '@tileloom/core';
import { dashboardQueries } from '@tileloom/core/queries';

export async function prefetchDashboard(
  dashboard: Dashboard,
  // Your server's data sources: the ids the browser's have, reading your database directly.
  dataSources: readonly AnyDataSource[],
  context: Record<string, unknown>,
): Promise<DehydratedState> {
  // One client per request: its data is this user's.
  const queryClient = new QueryClient();
  const queries = dashboardQueries(dashboard, { dataSources, context });
  // A query that fails is left out; its tile loads in the browser instead.
  await Promise.all(queries.map((query) => queryClient.prefetchQuery(query)));
  // Plain JSON. Send it to the browser the way your framework sends props or loader data.
  return dehydrate(queryClient);
}
