import { useCallback, useMemo, useState } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { Dashboard, formWidget, type DashboardJson } from '@tileloom/react';
import { kpi, list } from '@tileloom/widgets';
import { line } from '@tileloom/widgets/line';
import { saveDashboard, type Prefetched } from '../src/dashboard.functions.ts';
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
  /** From the route's loader: the tiles' data, fetched on the server. */
  prefetched: Prefetched;
}

export function StoreDashboard({ saved: loaded, session, prefetched }: Props) {
  // One QueryClient for the life of the page, made here and not at the top of the file: this
  // component also renders on the server, once per request, and a client shared between requests
  // would show one user's data to the next.
  const [queryClient] = useState(() => {
    // What came with the page counts as fresh for a minute. Without a staleTime every tile would
    // fetch again as soon as the page hydrates.
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
    for (const { queryKey, data } of prefetched) client.setQueryData(queryKey, data);
    return client;
  });
  // What the server sent, then whatever was saved last. tileloom shows its `dashboard` prop
  // again the moment a save succeeds, so the prop has to be the saved dashboard by then.
  const [saved, setSaved] = useState(loaded);
  const actions = useMemo(
    () => allActions.filter((action) => session.actions.includes(action.id)),
    [session],
  );
  const context = useMemo(() => ({ storeId: session.user.storeId }), [session]);

  const save = useCallback(async (next: DashboardJson) => {
    // Calling a server function from the browser is a POST to /_serverFn/…. `next` travels as
    // the argument.
    const result = await saveDashboard({ data: next });
    // The function returns a refusal instead of throwing it. tileloom wants a rejection: it keeps
    // the user's changes and tells them the save failed.
    if (result.status !== 204) throw new Error(`The save was refused (${result.status}).`);
    setSaved({ dashboard: next, problem: false });
  }, []);

  return (
    <>
      {saved.problem && (
        <p role="status" className="notice">
          The saved dashboard in data/dashboard.json couldn&apos;t be read, so the starter dashboard
          is shown. Saving replaces the file.
        </p>
      )}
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
        queryClient={queryClient}
      />
    </>
  );
}
