import { connection } from 'next/server';
import { StoreDashboard } from '@/client/dashboard.tsx';
import { readDashboard } from '@/shared/dashboard-store.ts';
import { currentUser, sessionFor } from '@/shared/session.ts';

// A server component: this runs on the server only, on every request.
export default async function Page() {
  // Without this, `next build` would render the page once, with the dashboard and the user of
  // the build machine, and serve that to everyone.
  await connection();
  // 1. Who is signed in. The server decides; the browser is only told.
  const session = sessionFor(currentUser());
  // 2. The saved dashboard, already checked with tileloom's `loadDashboard`.
  const saved = await readDashboard();
  return (
    <main>
      <header>
        <h1>Coffee shop example</h1>
        <p>
          Signed in as {session.user.name} ({session.user.role}) · {session.user.storeName}
        </p>
      </header>
      {/* 3. Render. Everything passed here is plain JSON, so it can cross to the browser. */}
      <StoreDashboard saved={saved} session={session} />
    </main>
  );
}
