// A Vite app with one KPI tile and nothing else, for tests/host-bundle.test.ts.
import { createElement } from 'react';
import '@tileloom/react/styles.css';
import { createRoot } from 'react-dom/client';
import { Dashboard, defineDataSource } from '@tileloom/react';
import { kpi } from '@tileloom/widgets/kpi';

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  query: async () => ({ value: 100 }),
});

createRoot(document.getElementById('root')).render(
  createElement(Dashboard, {
    dashboard: {
      version: 2,
      title: 'Sales',
      layout: { lg: [{ i: 'k', x: 0, y: 0, w: 3, h: 3 }] },
      widgets: [
        { id: 'k', type: 'kpi', queries: [{ slot: 'value', dataSourceId: 'revenue', params: {} }] },
      ],
    },
    widgetTypes: [kpi],
    dataSources: [revenue],
  }),
);
