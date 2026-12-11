import { useRevalidator, type ShouldRevalidateFunctionArgs } from 'react-router';
import { StoreDashboard } from '../../client/dashboard.tsx';
import { readDashboard } from '../../shared/dashboard-store.ts';
import { BODY_LIMITS, mayPutDashboard, putDashboard } from '../../shared/handlers.ts';
import { currentUser, sessionFor } from '../../shared/session.ts';
import type { Route } from './+types/home';
import { withBody } from './api/http.ts';

/** What a save answers: the status `PUT /api/dashboard` has in the Vite example, and why. */
export interface SaveResult {
  status: number;
  error?: string;
}

// Runs on the server, for the first request and again after a save. There is no try/catch:
// `npm start` logs what a loader throws in the terminal and sends the browser only "Unexpected
// Server Error". (TanStack Start sends the message, so that example catches and logs.)
export async function loader() {
  // 1. Who is signed in. The server decides; the browser is only told.
  const session = sessionFor(currentUser());
  // 2. The saved dashboard, already checked with tileloom's `loadDashboard`.
  const saved = await readDashboard();
  return { session, saved };
}

// The save. An action is an endpoint anyone can call with any body, so nothing in the request
// is trusted. It returns a refusal and doesn't throw it: what an action throws is shown by the
// ErrorBoundary below, in place of the page.
export async function action({ request }: Route.ActionArgs): Promise<SaveResult> {
  if (request.method !== 'POST') return { status: 405, error: 'Method not allowed.' };
  const user = currentUser();
  // Permission first, before the body is read. Then JSON only, at most 256 kB, then tileloom's
  // loadDashboard inside putDashboard, then the write.
  const { status, body } =
    mayPutDashboard(user) ??
    (await withBody(request, BODY_LIMITS.dashboard, (input) => putDashboard(user, input)));
  const error = (body as { error?: unknown } | undefined)?.error;
  return typeof error === 'string' ? { status, error } : { status };
}

// Runs in the browser, around the call to the server's action. Without this, a save that can't
// reach the server, or an action that throws, renders the ErrorBoundary below in place of the
// page, and the user's unsaved changes go with it.
export async function clientAction({ serverAction }: Route.ClientActionArgs): Promise<SaveResult> {
  try {
    return await serverAction();
  } catch {
    return { status: 0, error: "The server couldn't be reached." };
  }
}

// After an action React Router runs the loader again. Only after a save that worked: after a
// refused or failed one there is nothing new to load, and a loader that fails then would replace
// the page, edits and all.
export function shouldRevalidate({
  actionResult,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  return actionResult === undefined
    ? defaultShouldRevalidate
    : (actionResult as SaveResult).status === 204;
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { session, saved } = loaderData;
  return (
    <main>
      <header>
        <h1>Coffee shop example</h1>
        <p>
          Signed in as {session.user.name} ({session.user.role}) · {session.user.storeName}
        </p>
      </header>
      {/* 3. Render. The loader's data is plain JSON; the functions are in client/dashboard.tsx. */}
      <StoreDashboard saved={saved} session={session} />
    </main>
  );
}

// Shown when the loader throws: the dashboard file can't be read, or DEMO_USER isn't a user
// this example has. `revalidate()` runs the loader again. It is on this route and not the root,
// so the document around it stays as it is and only this part is swapped.
export function ErrorBoundary() {
  const { revalidate } = useRevalidator();
  return (
    <main>
      <header>
        <h1>Coffee shop example</h1>
      </header>
      <p role="alert" className="notice">
        Couldn&apos;t load the dashboard. The terminal running the example says why.{' '}
        <button type="button" onClick={() => void revalidate()}>
          Try again
        </button>
      </p>
    </main>
  );
}
