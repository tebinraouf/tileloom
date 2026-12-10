import { useState } from 'react';
import {
  bind,
  Dashboard,
  defineDataSource,
  loadDashboard,
  type DashboardJson,
} from '@tileloom/react';
import { kpi } from '@tileloom/widgets/kpi';
import { line } from '@tileloom/widgets/line';
import '@tileloom/react/styles.css';
import * as z from 'zod';

// 1. Data sources: your code, calling your API. tileloom never fetches anything itself.
//    A thrown error shows in the widget, with a Try again button.
async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Couldn't load ${url} (HTTP ${response.status})`);
  return response.json() as Promise<T>;
}

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: z.object({ customerId: z.string() }),
  async query({ customerId }, { signal }) {
    const { total, lastMonth } = await getJson<{ total: number; lastMonth: number }>(
      `/api/customers/${customerId}/revenue`,
      signal,
    );
    return { value: total, previous: lastMonth, unit: 'USD' };
  },
});

const orders = defineDataSource({
  id: 'orders',
  name: 'Orders per day',
  returns: 'series',
  paramsSchema: z.object({ customerId: z.string() }),
  async query({ customerId }, { signal }) {
    const days = await getJson<{ date: string; count: number }[]>(
      `/api/customers/${customerId}/orders`,
      signal,
    );
    return {
      x: { type: 'date' },
      series: [{ key: 'orders', label: 'Orders', points: days.map((d) => [d.date, d.count]) }],
    };
  },
});

// 2. A starting dashboard. `bind('customerId')` reads the value from the page's context,
//    so one saved dashboard works for every customer.
const starter: DashboardJson = {
  version: 2,
  title: 'Customer overview',
  layout: {
    lg: [
      { i: 'revenue', x: 0, y: 0, w: 4, h: 3 },
      { i: 'orders', x: 4, y: 0, w: 8, h: 5 },
    ],
  },
  widgets: [
    {
      id: 'revenue',
      type: 'kpi',
      title: 'Revenue',
      queries: [
        { slot: 'value', dataSourceId: 'revenue', params: { customerId: bind('customerId') } },
      ],
    },
    {
      id: 'orders',
      type: 'line',
      title: 'Orders',
      queries: [
        { slot: 'primary', dataSourceId: 'orders', params: { customerId: bind('customerId') } },
      ],
    },
  ],
};

// 3. Render it. You decide where dashboards are saved; here it's localStorage.
export function CustomerDashboard({ customerId }: { customerId: string }) {
  const [saved, setSaved] = useState<DashboardJson>(() => {
    const result = loadDashboard(JSON.parse(localStorage.getItem('dashboard') ?? 'null'));
    return result.ok ? result.dashboard : starter;
  });

  return (
    <Dashboard
      dashboard={saved}
      widgetTypes={[kpi, line]}
      dataSources={[revenue, orders]}
      context={{ customerId }}
      contextSchema={z.object({ customerId: z.string() })}
      canEdit
      onSave={(next) => {
        localStorage.setItem('dashboard', JSON.stringify(next));
        setSaved(next);
      }}
    />
  );
}
