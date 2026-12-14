import { Suspense } from 'react';
import { connection } from 'next/server';
import { readDashboard } from './dashboard-store';
import { SalesDashboard } from './sales-dashboard';

export default function Home() {
  return (
    <main style={{ padding: '2rem' }}>
      <Suspense fallback={<p>Loading the dashboard…</p>}>
        <SavedDashboard />
      </Suspense>
    </main>
  );
}

// A server component. `connection()` makes it run on every request, so each visitor gets the
// last saved dashboard instead of the one there was when you ran `next build`.
async function SavedDashboard() {
  await connection();
  return <SalesDashboard initial={readDashboard()} />;
}
