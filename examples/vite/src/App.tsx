import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dashboard, formWidget, type DashboardJson } from '@tileloom/react';
import { kpi, list } from '@tileloom/widgets';
import { line } from '@tileloom/widgets/line';
import { contextSchema } from '../shared/catalog.ts';
import type { Session } from '../shared/session.ts';
import { allActions } from './actions.ts';
import { api } from './api.ts';
import { dataSources } from './data-sources.ts';

// Defined once, outside the component, so the dashboard isn't handed new arrays on every render.
const widgetTypes = [kpi, line, list, formWidget];
// A viewer's saved dashboard still has the form tile. tileloom's own message for an action that
// isn't registered is written for developers, so the page says it in the viewer's terms.
const labels = { unknownAction: () => "Your account can't use this form." };

type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; session: Session; dashboard: DashboardJson; problem: boolean };

export function App() {
  const [state, setState] = useState<State>({ status: 'loading' });
  // Only Try again raises `attempt`, so `attempt > 0` means a retry.
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      // 1. Who is signed in. The server decides; the page only shows what it is told.
      api<Session>('/api/session', { signal }),
      // 2. The saved dashboard. The server has already checked it with `loadDashboard`.
      api<{ dashboard: DashboardJson; problem: boolean }>('/api/dashboard', { signal }),
    ]).then(
      ([session, saved]) => setState({ status: 'ready', session, ...saved }),
      (error: unknown) => {
        if (signal.aborted) return;
        console.error(error);
        setState({ status: 'failed' });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  // After a retry works the button is gone. Focus left on the page goes to the heading; never on
  // the first load, and never when the user has moved it.
  useEffect(() => {
    if (state.status === 'ready' && attempt > 0 && document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [state.status, attempt]);

  const session = state.status === 'ready' ? state.session : undefined;
  const actions = useMemo(
    () => allActions.filter((action) => session?.actions.includes(action.id)),
    [session],
  );
  const context = useMemo(() => ({ storeId: session?.user.storeId }), [session]);

  // A failed save rejects, and tileloom tells the user their changes are still there.
  const save = useCallback(async (next: DashboardJson) => {
    await api('/api/dashboard', { method: 'PUT', json: next });
    setState((current) =>
      current.status === 'ready' ? { ...current, dashboard: next, problem: false } : current,
    );
  }, []);

  return (
    <main>
      <header>
        <h1 ref={heading} tabIndex={-1}>
          Coffee shop example
        </h1>
        {session && (
          <p>
            Signed in as {session.user.name} ({session.user.role}) · {session.user.storeName}
          </p>
        )}
      </header>
      {state.status === 'loading' && <p role="status">Loading the dashboard…</p>}
      {state.status === 'failed' && (
        <p role="alert" className="notice">
          Couldn&apos;t load the dashboard. Is the example&apos;s server running? Start it with{' '}
          <code>npm run dev</code>, or <code>npm start</code> after a build.{' '}
          <code>vite preview</code> serves only the page, not the server.
        </p>
      )}
      {/* Stays mounted while it retries, so focus stays on it. */}
      {(state.status === 'failed' || attempt > 0) && state.status !== 'ready' && (
        <button
          type="button"
          aria-disabled={state.status === 'loading' || undefined}
          onClick={() => {
            if (state.status !== 'failed') return;
            setState({ status: 'loading' });
            setAttempt((current) => current + 1);
          }}
        >
          Try again
        </button>
      )}
      {state.status === 'ready' && (
        <>
          {state.problem && (
            <p role="status" className="notice">
              The saved dashboard in data/dashboard.json couldn&apos;t be read, so the starter
              dashboard is shown. Saving replaces the file.
            </p>
          )}
          {/* 3. Render. The user decides the context, whether Edit is offered, and the actions. */}
          <Dashboard
            dashboard={state.dashboard}
            widgetTypes={widgetTypes}
            dataSources={dataSources}
            actions={actions}
            context={context}
            contextSchema={contextSchema}
            canEdit={session?.canEdit}
            onSave={save}
            labels={labels}
          />
        </>
      )}
    </main>
  );
}
