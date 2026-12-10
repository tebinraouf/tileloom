import { Dashboard, defineDataSource, type DashboardJson } from '@tileloom/react';
import preview from '../../../.storybook/preview';
import { table } from './table';

// Sample data only. A real app's data sources call its own API.
const customers = ['Acme', 'Globex', 'Initech', 'Umbrella', 'Hooli', 'Stark', 'Wayne', 'Wonka'];
const orders = defineDataSource({
  id: 'orders',
  name: 'Orders',
  returns: 'table',
  query: async () => ({
    columns: [
      { key: 'id', label: 'Order', type: 'string' as const },
      { key: 'customer', label: 'Customer', type: 'string' as const },
      { key: 'total', label: 'Total', type: 'number' as const },
      { key: 'placed', label: 'Placed', type: 'date' as const },
      { key: 'paid', label: 'Paid', type: 'boolean' as const },
    ],
    rows: Array.from({ length: 5000 }, (_, i) => ({
      id: `#${10000 + i}`,
      customer: customers[(i * 7) % customers.length]!,
      total: Math.round(((i * 7919) % 100000) / 7) / 10,
      placed: new Date(Date.UTC(2026, 0, 1) + ((i * 104729) % 31536000) * 1000).toISOString(),
      paid: i % 5 !== 0 ? true : i % 3 === 0 ? null : false,
    })),
  }),
});
const team = defineDataSource({
  id: 'team',
  name: 'Team',
  returns: 'table',
  query: async () => ({
    columns: [
      { key: 'name', label: 'Name', type: 'string' as const },
      { key: 'role', label: 'Role', type: 'string' as const },
      { key: 'tickets', label: 'Open tickets', type: 'number' as const },
    ],
    rows: [
      { name: 'Ana', role: 'Support', tickets: 12 },
      { name: 'Bo', role: 'Engineering', tickets: 3 },
      { name: 'Chidi', role: 'Support', tickets: 9 },
      { name: 'Dara', role: 'Design', tickets: null },
    ],
  }),
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Tables',
  layout: {
    lg: [
      { i: 'orders', x: 0, y: 0, w: 8, h: 8 },
      { i: 'team', x: 8, y: 0, w: 4, h: 5 },
    ],
  },
  widgets: [
    {
      id: 'orders',
      type: 'table',
      title: '5,000 orders',
      queries: [{ slot: 'rows', dataSourceId: 'orders' }],
      options: { decimals: 2 },
    },
    {
      id: 'team',
      type: 'table',
      title: 'Team',
      queries: [{ slot: 'rows', dataSourceId: 'team' }],
    },
  ],
};

const meta = preview.meta({
  title: 'Widgets/Table',
  component: Dashboard,
  args: { dashboard, widgetTypes: [table], dataSources: [orders, team], canEdit: false },
  parameters: {
    docs: {
      description: {
        component:
          'The table from `@tileloom/widgets/table`, built on TanStack Table. Click a column header to sort. The orders table has 5,000 rows and renders only the ones in view, using TanStack Virtual; tables of 100 rows or fewer render every row.',
      },
    },
  },
});

export default meta;

export const Tables = meta.story({});
