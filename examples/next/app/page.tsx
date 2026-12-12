import { dehydrate, QueryClient } from '@tanstack/react-query';
import { dashboardQueries } from '@tileloom/core/queries';
import { connection } from 'next/server';
import { StoreDashboard } from '@/client/dashboard.tsx';
import { serverDataSources } from '@/server/data-sources.ts';
import { readDashboard } from '@/shared/dashboard-store.ts';
import { currentUser, sessionFor } from '@/shared/session.ts';

// A server component: this runs on the server only, on every request.
export default async function Page() {
  // Without this, `next build` would render the page once, with the dashboard and the user of
  // the build machine, and serve that to everyone.
  await connection();
  // 1. Who is signed in. The server decides; the browser is only told.
  const user = currentUser();
  const session = sessionFor(user);
  // 2. The saved dashboard, already checked with tileloom's `loadDashboard`.
  const saved = await readDashboard();
  // 3. The tiles' data. A new QueryClient for every request: what it holds is this user's.
  const queryClient = new QueryClient();
  const queries = dashboardQueries(saved.dashboard, {
    dataSources: serverDataSources(user),
    // The same context client/dashboard.tsx gives <Dashboard>, or the keys don't match.
    context: { storeId: session.user.storeId },
  });
  // A query that fails is left out, and its tile loads in the browser instead.
  await Promise.all(queries.map((query) => queryClient.prefetchQuery(query)));
  return (
    <main>
      <header>
        <h1>Coffee shop example</h1>
        <p>
          Signed in as {session.user.name} ({session.user.role}) · {session.user.storeName}
        </p>
      </header>
      {/* 4. Render. Everything passed here is plain JSON, so it can cross to the browser. */}
      <StoreDashboard saved={saved} session={session} prefetched={dehydrate(queryClient)} />
    </main>
  );
}
