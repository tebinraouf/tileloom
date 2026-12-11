import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFetcher } from 'react-router';
import { Dashboard, formWidget, type DashboardJson } from '@tileloom/react';
import { kpi, list } from '@tileloom/widgets';
import { line } from '@tileloom/widgets/line';
import type { clientAction } from '../app/routes/home.tsx';
import { contextSchema } from '../shared/catalog.ts';
import type { Session } from '../shared/session.ts';
import { allActions } from './actions.ts';
import { dataSources } from './data-sources.ts';

// Defined once, outside the component, so the dashboard isn't handed new arrays on every render.
const widgetTypes = [kpi, line, list, formWidget];
// A viewer's saved dashboard still has the form tile. tileloom's own message for an action that
// isn't registered is written for developers, so the page says it in the viewer's terms.
const labels = { unknownAction: () => "Your account can't use this form." };

interface Props {
  /** From the route's loader: the saved dashboard, and whether the file had to be ignored. */
  saved: { dashboard: DashboardJson; problem: boolean };
  session: Session;
}

export function StoreDashboard({ saved, session }: Props) {
  const actions = useMemo(
    () => allActions.filter((action) => session.actions.includes(action.id)),
    [session],
  );
  const context = useMemo(() => ({ storeId: session.user.storeId }), [session]);

  const fetcher = useFetcher<typeof clientAction>();
  // onSave has to return a promise. A fetcher reports through state, so the promise is settled
  // here, once React has the action's answer and, after a save that worked, the loader's fresh
  // data. Reading `fetcher.data` straight after `await fetcher.submit()` can give the answer to
  // the save before this one: React may not have rendered the new one yet.
  const waiting = useRef<{ resolve: () => void; reject: (error: Error) => void }>(null);
  useEffect(() => {
    const save = waiting.current;
    // A fetcher that is idle with no data hasn't run yet. A save can't end that way: the action
    // and `clientAction` always return an answer.
    if (!save || fetcher.state !== 'idle' || !fetcher.data) return;
    waiting.current = null;
    // The action returns a refusal instead of throwing it. tileloom wants a rejection: it keeps
    // the user's changes and tells them the save failed.
    if (fetcher.data.status === 204) save.resolve();
    else save.reject(new Error(`The save was refused (${fetcher.data.status}).`));
  }, [fetcher.state, fetcher.data]);

  const { submit } = fetcher;
  const save = useCallback(
    (next: DashboardJson) =>
      new Promise<void>((resolve, reject) => {
        waiting.current = { resolve, reject };
        // A POST to this route's action, as JSON text. (React Router's type for a JSON body wants
        // index signatures, which tileloom's dashboard types don't have, so it goes as a string.)
        void submit(JSON.stringify(next), { method: 'post', encType: 'application/json' });
      }),
    [submit],
  );

  return (
    <>
      {saved.problem && (
        <p role="status" className="notice">
          The saved dashboard in data/dashboard.json couldn&apos;t be read, so the starter dashboard
          is shown. Saving replaces the file.
        </p>
      )}
      {/* After a save that worked React Router runs the loader again, so `saved` is what the
          server now has. The page keeps no copy of its own. */}
      <Dashboard
        dashboard={saved.dashboard}
        widgetTypes={widgetTypes}
        dataSources={dataSources}
        actions={actions}
        context={context}
        contextSchema={contextSchema}
        canEdit={session.canEdit}
        onSave={save}
        labels={labels}
      />
    </>
  );
}
