import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { bind, Dashboard, formWidget, loadDashboard, type DashboardJson } from '@tileloom/react';
import { kpi, list, table } from '@tileloom/widgets';
import { bar } from '@tileloom/widgets/bar';
import { line } from '@tileloom/widgets/line';
import * as z from 'zod';
import { logOrder, orders, revenue, STORES, topProducts } from '../landing/demo-sources';

// The playground stands in for a host app: it owns the saved dashboard (here, in
// localStorage), the page context (the store picker) and the data sources.

const STORAGE_KEY = 'tileloom-playground-dashboard';

const widgetTypes = [kpi, line, bar, table, list, formWidget];
const dataSources = [revenue, orders, topProducts];
const actions = [logOrder];

const contextSchema = z.object({
  storeId: z.enum(STORES.map((store) => store.id)).meta({ title: 'store' }),
});

const starter: DashboardJson = {
  version: 2,
  title: 'Store overview',
  layout: {
    lg: [
      { i: 'revenue', x: 0, y: 0, w: 4, h: 3 },
      { i: 'orders', x: 4, y: 0, w: 8, h: 6 },
      { i: 'products', x: 0, y: 3, w: 4, h: 5 },
      { i: 'log-order', x: 4, y: 6, w: 4, h: 7 },
    ],
  },
  widgets: [
    {
      id: 'revenue',
      type: 'kpi',
      title: 'Revenue',
      queries: [{ slot: 'value', dataSourceId: 'revenue', params: { storeId: bind('storeId') } }],
    },
    {
      id: 'orders',
      type: 'line',
      title: 'Daily orders',
      queries: [
        { slot: 'primary', dataSourceId: 'daily-orders', params: { storeId: bind('storeId') } },
      ],
      options: { area: true },
    },
    {
      id: 'products',
      type: 'list',
      title: 'Top products',
      queries: [
        {
          slot: 'items',
          dataSourceId: 'top-products',
          params: { storeId: bind('storeId'), limit: 6 },
        },
      ],
    },
    {
      id: 'log-order',
      type: 'form',
      title: 'Log an order',
      queries: [],
      // Written out, because `options` is typed as plain JSON and `bind()` returns a binding.
      options: { action: 'log-order', inputs: { storeId: { $ctx: 'storeId' } } },
    },
  ],
};

/** The saved dashboard, or the starter when nothing valid is saved. */
function loadSaved(): { dashboard: DashboardJson; problem: boolean } {
  const text = localStorage.getItem(STORAGE_KEY);
  if (text === null) return { dashboard: starter, problem: false };
  try {
    // JSON.parse only: saved dashboards are data, never run as code.
    const result = loadDashboard(JSON.parse(text));
    if (result.ok) return { dashboard: result.dashboard, problem: false };
  } catch {
    // Fall through: not JSON.
  }
  return { dashboard: starter, problem: true };
}

export function Playground() {
  const [initial] = useState(loadSaved);
  const [dashboard, setDashboard] = useState(initial.dashboard);
  const [problem, setProblem] = useState(initial.problem);
  const [storeId, setStoreId] = useState<string>(STORES[0].id);
  const [version, setVersion] = useState(0);

  const save = (next: DashboardJson) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setDashboard(next);
    setProblem(false);
  };

  const reset = () => {
    localStorage.removeItem(STORAGE_KEY);
    setDashboard(starter);
    setProblem(false);
    // Remounts the dashboard, which also leaves edit mode.
    setVersion((current) => current + 1);
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <header className="flex flex-wrap items-center gap-4 border-b border-stone-200 px-6 py-3 dark:border-stone-800">
        <Link to="/" className="font-bold">
          tileloom
        </Link>
        <span className="text-sm text-stone-500">Playground</span>
        <label className="ml-auto flex items-center gap-2 text-sm">
          Store
          <select
            value={storeId}
            onChange={(event) => setStoreId(event.target.value)}
            className="rounded-md border border-stone-300 bg-transparent px-2 py-1 dark:border-stone-700"
          >
            {STORES.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={reset}
          className="rounded-md border border-stone-300 px-3 py-1 text-sm hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-900"
        >
          Reset
        </button>
      </header>
      <main className="mx-auto max-w-6xl p-6">
        <p className="mb-4 max-w-prose text-sm text-stone-600 dark:text-stone-400">
          Press Edit to move, resize, change, remove or add widgets, or to set the dashboard&apos;s
          title and auto-refresh, then Save. The dashboard is saved in this browser&apos;s
          localStorage. Every widget reads the store picked above through a context binding. Log an
          order in the form tile and Revenue and Top products fetch again. The numbers are
          generated, and logged orders are gone when the page reloads.
        </p>
        {problem && (
          <p role="status" className="mb-4 text-sm text-amber-700 dark:text-amber-400">
            The saved dashboard couldn&apos;t be loaded, so the starter dashboard is shown. Saving
            replaces it.
          </p>
        )}
        <Dashboard
          key={version}
          dashboard={dashboard}
          widgetTypes={widgetTypes}
          dataSources={dataSources}
          actions={actions}
          context={{ storeId }}
          contextSchema={contextSchema}
          canEdit
          onSave={save}
        />
      </main>
    </div>
  );
}
