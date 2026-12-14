// A Vite app with a KPI tile and a line chart, for tests/host-bundle.test.ts.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { Dashboard, defineDataSource } from '@tileloom/react';
import { kpi } from '@tileloom/widgets/kpi';
import { line } from '@tileloom/widgets/line';

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  query: async () => ({ value: 100 }),
});
const daily = defineDataSource({
  id: 'daily',
  name: 'Daily revenue',
  returns: 'series',
  query: async () => ({ x: { type: 'string' }, series: [{ key: 'v', points: [['Mon', 1]] }] }),
});

createRoot(document.getElementById('root')).render(
  createElement(Dashboard, {
    dashboard: {
      version: 2,
      title: 'Sales',
      layout: {
        lg: [
          { i: 'k', x: 0, y: 0, w: 3, h: 3 },
          { i: 'l', x: 3, y: 0, w: 6, h: 5 },
        ],
      },
      widgets: [
        { id: 'k', type: 'kpi', queries: [{ slot: 'value', dataSourceId: 'revenue', params: {} }] },
        {
          id: 'l',
          type: 'line',
          queries: [{ slot: 'primary', dataSourceId: 'daily', params: {} }],
        },
      ],
    },
    widgetTypes: [kpi, line],
    dataSources: [revenue, daily],
  }),
);
