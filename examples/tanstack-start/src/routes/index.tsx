import { createFileRoute, useRouter } from '@tanstack/react-router';
import { StoreDashboard } from '../../client/dashboard.tsx';
import { loadPage } from '../dashboard.functions.ts';

export const Route = createFileRoute('/')({
  // Runs on the server for the first request, and through /_serverFn/ on a later navigation.
  loader: () => loadPage(),
  // The HTML holds this user's numbers, so no shared cache may keep it.
  headers: () => ({ 'Cache-Control': 'private, no-store' }),
  component: Page,
  pendingComponent: Loading,
  errorComponent: LoadError,
});

function Page() {
  const { session, saved, prefetched } = Route.useLoaderData();
  return (
    <main>
      <header>
        <h1>Coffee shop example</h1>
        <p>
          Signed in as {session.user.name} ({session.user.role}) · {session.user.storeName}
        </p>
      </header>
      {/* 4. Render. The loader's data is plain JSON; the functions are in client/dashboard.tsx. */}
      <StoreDashboard saved={saved} session={session} prefetched={prefetched} />
    </main>
  );
}

function Loading() {
  return (
    <main>
      <header>
        <h1>Coffee shop example</h1>
      </header>
      <p role="status">Loading the dashboard…</p>
    </main>
  );
}

// Shown when the loader throws: the dashboard file can't be read, or DEMO_USER isn't a user
// this example has. `invalidate()` runs the loader again.
function LoadError() {
  const router = useRouter();
  return (
    <main>
      <header>
        <h1>Coffee shop example</h1>
      </header>
      <p role="alert" className="notice">
        Couldn&apos;t load the dashboard. The terminal running the example says why.{' '}
        <button type="button" onClick={() => void router.invalidate()}>
          Try again
        </button>
      </p>
    </main>
  );
}
