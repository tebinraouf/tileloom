'use client';
import { useState } from 'react';
import { hydrate, QueryClient, type DehydratedState } from '@tanstack/react-query';
import { Dashboard, type DashboardProps } from '@tileloom/react';

export function PrefetchedDashboard({
  prefetched,
  ...props
}: DashboardProps & { prefetched: DehydratedState }) {
  const [queryClient] = useState(() => {
    // Data that came with the page counts as fresh for a minute. Without a staleTime every tile
    // would fetch again as soon as the page hydrates.
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
    hydrate(client, prefetched);
    return client;
  });
  return <Dashboard {...props} queryClient={queryClient} />;
}
