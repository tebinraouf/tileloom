import { QueryClient } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import type { JsonValue, ShapedResult } from '@tileloom/core';
import { dashboardQueries } from '@tileloom/core/queries';
import { serverDataSources } from '../server/data-sources.ts';
import { readDashboard } from '../shared/dashboard-store.ts';
import { putDashboard } from '../shared/handlers.ts';
import { currentUser, sessionFor } from '../shared/session.ts';

// Server functions: the code inside .handler() only ever runs on the server. In the browser,
// calling one is a request to /_serverFn/<id>, and that address answers anyone who sends one.

/**
 * The tiles' data as pairs of a query key and its result. TanStack Query's own `dehydrate()`
 * output has fields typed `unknown`, which a server function's types refuse.
 */
export type Prefetched = { queryKey: JsonValue[]; data: ShapedResult }[];

/** What the page needs to render: who is signed in, the saved dashboard and the tiles' data. */
export const loadPage = createServerFn().handler(async () => {
  try {
    // The answer holds this user's numbers, and /_serverFn/<id> is the same address for every
    // user, so no cache may keep it.
    setResponseHeader('Cache-Control', 'private, no-store');
    // 1. Who is signed in. The server decides; the browser is only told.
    const user = currentUser();
    const session = sessionFor(user);
    // 2. The saved dashboard, already checked with tileloom's `loadDashboard`.
    const saved = await readDashboard();
    // 3. The tiles' data. A new QueryClient for every call: what it holds is this user's.
    const queryClient = new QueryClient();
    const queries = dashboardQueries(saved.dashboard, {
      dataSources: serverDataSources(user),
      // The same context client/dashboard.tsx gives <Dashboard>, or the keys don't match.
      context: { storeId: session.user.storeId },
    });
    // A query that fails is left out, and its tile loads in the browser instead.
    await Promise.all(queries.map((query) => queryClient.prefetchQuery(query)));
    const prefetched: Prefetched = queries.flatMap(({ queryKey }) => {
      const data = queryClient.getQueryData<ShapedResult>(queryKey);
      // The key is JSON already: dashboardQueries leaves out one that JSON can't hold.
      return data === undefined ? [] : [{ queryKey: [...queryKey] as JsonValue[], data }];
    });
    return { session, saved, prefetched };
  } catch (cause) {
    // TanStack Start sends a thrown error's message to the browser and doesn't log it. So both
    // functions catch: the details go to the terminal, and the browser gets a fixed sentence.
    console.error(cause);
    // eslint-disable-next-line preserve-caught-error -- the browser gets no part of the cause
    throw new Error("The dashboard couldn't be loaded.");
  }
});

/** The status `PUT /api/dashboard` has in the other examples, and the server's sentence for a refusal. */
export interface SaveResult {
  status: number;
  error?: string;
}

export const saveDashboard = createServerFn({ method: 'POST' })
  // The argument is whatever a client sent, so its type is `unknown`. Nothing is checked here:
  // the handler asks who is signed in first, so someone who may not save learns nothing about
  // the checks after it.
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<SaveResult> => {
    try {
      // putDashboard checks the user, then runs tileloom's loadDashboard on the input before
      // anything is written. 204 saved, 403 may not edit, 422 not a dashboard, 413 too large.
      const { status, body } = await putDashboard(currentUser(), data);
      const message = (body as { error?: unknown } | undefined)?.error;
      // Returned, not thrown: a refusal is an answer, and the page turns it into a rejection.
      return { status, ...(typeof message === 'string' && { error: message }) };
    } catch (cause) {
      // The file couldn't be written, or DEMO_USER isn't a user. As in loadPage, but returned.
      console.error(cause);
      return { status: 500, error: "The dashboard couldn't be saved." };
    }
  });
