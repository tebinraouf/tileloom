import { useState } from 'react';
import { bind, Dashboard, defineDataSource, type DashboardJson } from '@tileloom/react';
import { kpi, list, table } from '@tileloom/widgets';
import { bar } from '@tileloom/widgets/bar';
import { line } from '@tileloom/widgets/line';
import '@tileloom/react/styles.css';
import * as z from 'zod';

// Sample data, kept in memory. In your app, `query` calls your API instead.
const STORES = {
  harbor: { name: 'Harbor Street', orders: [42, 51, 47, 60, 58, 73, 69] },
  oldtown: { name: 'Old Town', orders: [18, 22, 31, 27, 35, 40, 38] },
};
type StoreId = keyof typeof STORES;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const storeParams = z.object({ storeId: z.enum(['harbor', 'oldtown']) });

// A data source is an id, a result shape and a `query` function.
const ordersThisWeek = defineDataSource({
  id: 'orders-this-week',
  name: 'Orders this week',
  returns: 'scalar',
  paramsSchema: storeParams,
  async query({ storeId }) {
    const total = STORES[storeId].orders.reduce((sum, count) => sum + count, 0);
    return { value: total, label: 'Last 7 days' };
  },
});

const ordersPerDay = defineDataSource({
  id: 'orders-per-day',
  name: 'Orders per day',
  returns: 'series',
  paramsSchema: storeParams,
  async query({ storeId }) {
    const points = STORES[storeId].orders.map((count, day): [string, number] => [
      DAYS[day]!,
      count,
    ]);
    return { x: { type: 'string' }, series: [{ key: 'orders', label: 'Orders', points }] };
  },
});

const busiestDays = defineDataSource({
  id: 'busiest-days',
  name: 'Busiest days',
  returns: 'table',
  paramsSchema: storeParams,
  async query({ storeId }) {
    const rows = STORES[storeId].orders
      .map((orders, day) => ({ day: DAYS[day]!, orders }))
      .sort((a, b) => b.orders - a.orders);
    return {
      columns: [
        { key: 'day', label: 'Day', type: 'string' },
        { key: 'orders', label: 'Orders', type: 'number' },
      ],
      rows,
    };
  },
});

// The dashboard is plain JSON. `bind('storeId')` reads the value from `context` below,
// so the same saved dashboard works for every store.
const starter: DashboardJson = {
  version: 2,
  title: 'Store overview',
  layout: {
    lg: [
      { i: 'total', x: 0, y: 0, w: 4, h: 3 },
      { i: 'trend', x: 4, y: 0, w: 8, h: 5 },
    ],
  },
  widgets: [
    {
      id: 'total',
      type: 'kpi',
      title: 'Orders this week',
      queries: [
        { slot: 'value', dataSourceId: 'orders-this-week', params: { storeId: bind('storeId') } },
      ],
    },
    {
      id: 'trend',
      type: 'line',
      title: 'Orders per day',
      queries: [
        { slot: 'primary', dataSourceId: 'orders-per-day', params: { storeId: bind('storeId') } },
      ],
    },
  ],
};

export default function App() {
  // Your app owns both pieces of state: the page context and the saved dashboard.
  const [storeId, setStoreId] = useState<StoreId>('harbor');
  const [saved, setSaved] = useState(starter);

  return (
    <div>
      <label>
        Store{' '}
        <select value={storeId} onChange={(event) => setStoreId(event.target.value as StoreId)}>
          <option value="harbor">{STORES.harbor.name}</option>
          <option value="oldtown">{STORES.oldtown.name}</option>
        </select>
      </label>

      <Dashboard
        dashboard={saved}
        widgetTypes={[kpi, line, bar, table, list]}
        dataSources={[ordersThisWeek, ordersPerDay, busiestDays]}
        context={{ storeId }}
        contextSchema={storeParams}
        canEdit
        onSave={setSaved}
      />

      <details>
        <summary>The JSON your app received from onSave</summary>
        <pre>{JSON.stringify(saved, null, 2)}</pre>
      </details>
    </div>
  );
}
