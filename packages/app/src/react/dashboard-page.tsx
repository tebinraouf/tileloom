import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dashboard, type DashboardJson } from '@tileloom/react';
import { Notice, errorText } from './pages';
import { useApp } from './provider';

// Its own file, loaded with import() the first time a dashboard page opens, so an app without
// one never downloads the dashboard renderer.

/**
 * A saved dashboard. Its context is the host's plus the app's shared state, so a tile can follow
 * a filter picked on another page: `bind('owner')`.
 */
export default function DashboardPage({
  name,
  editable,
  title,
  state,
}: {
  name: string;
  editable?: boolean;
  title: string;
  state: Readonly<Record<string, unknown>>;
}) {
  const { dashboards, context } = useApp();
  const client = useQueryClient();
  const queryKey = ['tileloom-app', '$dashboard', name];
  const { data, error } = useQuery({
    queryKey,
    queryFn: () => dashboards!.load(name, context),
    enabled: !!dashboards,
  });
  if (!dashboards) {
    return <Notice role="alert">This page is a dashboard; pass dashboards to AppProvider.</Notice>;
  }
  if (error) return <Notice role="alert">{errorText(error)}</Notice>;
  if (!data) return <Notice>Loading…</Notice>;
  const save = dashboards.save;
  return (
    <section className="tl:flex tl:flex-col tl:gap-4">
      <h1 className="tl:text-xl tl:font-semibold">{title}</h1>
      <Dashboard
        dashboard={data}
        widgetTypes={dashboards.widgetTypes}
        dataSources={dashboards.dataSources}
        actions={dashboards.actions}
        context={{ ...context, ...state }}
        canEdit={!!editable && !!save}
        onSave={
          save
            ? async (next: DashboardJson) => {
                await save(name, next, context);
                client.setQueryData(queryKey, next);
              }
            : undefined
        }
      />
    </section>
  );
}
