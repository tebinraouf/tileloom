'use server';

import { putDashboard, type ApiResult } from '@/shared/handlers.ts';
import { currentUser } from '@/shared/session.ts';

// A server action is a public endpoint: anyone can POST to it with any body, whatever the
// TypeScript types say. So the argument is `unknown`, and who is asking comes from the server's
// own session, never from the argument.

/**
 * Saves the dashboard. Answers with the status and body that `PUT /api/dashboard` has in the
 * other examples: 204 when it is saved, 403 for a user who may not edit, 422 for something that
 * isn't a dashboard, 413 for one that is too large.
 */
export async function saveDashboard(dashboard: unknown): Promise<ApiResult> {
  // putDashboard checks the user first, then runs tileloom's loadDashboard on the input before
  // anything is written.
  return putDashboard(currentUser(), dashboard);
}
