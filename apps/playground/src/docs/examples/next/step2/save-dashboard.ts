'use server';

import { writeDashboard } from './dashboard-store';

// A server action is a public endpoint: anyone who can open the page can call it, with any
// body. So the argument is `unknown`. In your app, check here who is asking and whether they
// may save, with your own session.
export async function saveDashboard(dashboard: unknown): Promise<void> {
  writeDashboard(dashboard);
}
