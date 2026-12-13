import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Dashboard,
  createDashboard,
  type DashboardJson,
  type VariableValue,
} from '@tileloom/react';
import { useEffect, useState } from 'react';
import { Notice, errorText } from './pages';
import { parse, serialize, useApp } from './provider';

// Its own file, loaded with import() the first time a dashboard page opens, so an app without
// one never downloads the dashboard renderer.

/**
 * A saved dashboard. Its context is the host's plus the app's shared state, so a tile can follow
 * a filter picked on another page: `bind('owner')`.
 */
export default function DashboardPage({
  name,
  editable,
  filtersInUrl,
  title,
  state,
}: {
  name: string;
  editable?: boolean;
  filtersInUrl?: boolean;
  title: string;
  state: Readonly<Record<string, unknown>>;
}) {
  const { app, router, dashboards, context } = useApp();
  const client = useQueryClient();
  const [dirty, setDirty] = useState(false);
  const [conflict, setConflict] = useState(false);
  const queryKey = ['tileloom-app', '$dashboard', name];
  const { data, error } = useQuery({
    queryKey,
    queryFn: async ({ signal }): Promise<{ dashboard: DashboardJson; revision?: string }> => {
      if (!dashboards!.storage) return { dashboard: await dashboards!.load(name, context) };
      const stored = await dashboards!.storage.load(name, { signal });
      // Dashboard checks and upgrades what was saved, with a notice if it can't be read.
      return stored
        ? { ...stored, dashboard: stored.dashboard as DashboardJson }
        : { dashboard: createDashboard(title) };
    },
    enabled: !!dashboards,
    initialData: dashboards?.initial?.[name],
    // A saved dashboard changes rarely and a save here updates the cache, so a server-loaded
    // one isn't fetched again on mount.
    staleTime: 30_000,
  });

  // Unsaved edits: warn before the tab closes or reloads (decision 115).
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!dashboards) {
    return <Notice role="alert">This page is a dashboard; pass dashboards to AppProvider.</Notice>;
  }
  if (error) return <Notice role="alert">{errorText(error)}</Notice>;
  if (!data) return <Notice>Loading…</Notice>;
  const { storage, save } = dashboards;
  const store = async (next: DashboardJson) => {
    let revision = data.revision;
    if (storage) {
      try {
        ({ revision } = await storage.save(name, next, { revision: data.revision }));
      } catch (failure) {
        // By name: each entry point is bundled apart, so the class may be a different copy.
        if ((failure as Error | undefined)?.name === 'DashboardConflictError') setConflict(true);
        // Rejecting keeps the editor open with the changes.
        throw failure;
      }
    } else {
      await save!(name, next, context);
    }
    setConflict(false);
    client.setQueryData(queryKey, { dashboard: next, revision });
  };
  const canSave = !!storage || !!save;
  // Filters in the URL (decision 114): the dashboard checks these like any initialVariables.
  const inUrl = (data.dashboard.variables ?? []).filter(
    (variable) => filtersInUrl && !(variable.name in app.state),
  );
  const fromUrl: Record<string, VariableValue> = {};
  for (const variable of inUrl) {
    const raw = router.search[variable.name];
    const value = raw === undefined ? undefined : parse(variable, raw);
    if (value !== undefined) fromUrl[variable.name] = value as VariableValue;
  }
  const toUrl = (values: Record<string, VariableValue>) => {
    const search = { ...router.search };
    for (const { name: key } of inUrl) {
      if (key in values) search[key] = serialize(values[key]);
      else delete search[key];
    }
    router.navigate({ path: router.path, search }, { replace: true });
  };
  return (
    <section className="tl:flex tl:flex-col tl:gap-4">
      <h1 className="tl:text-xl tl:font-semibold">{title}</h1>
      {conflict && (
        <Notice role="alert">
          This dashboard was changed somewhere else since you opened it. Your edits are still here:
          copy what you need, then reload to see the latest.
        </Notice>
      )}
      <Dashboard
        dashboard={data.dashboard}
        widgetTypes={dashboards.widgetTypes}
        dataSources={dashboards.dataSources}
        actions={dashboards.actions}
        context={{ ...context, ...state }}
        canEdit={!!editable && canSave}
        onSave={canSave ? store : undefined}
        initialVariables={inUrl.length ? fromUrl : undefined}
        onVariablesChange={inUrl.length ? toUrl : undefined}
        onChange={() => setDirty(true)}
        onModeChange={(mode) => mode === 'view' && setDirty(false)}
      />
    </section>
  );
}
