import { Dashboard, defineDataSource, type DashboardJson } from '@tileloom/react';
import preview from '../../../.storybook/preview';
import { list } from './list';

// Sample data only. A real app's data sources call its own API.
const topCustomers = defineDataSource({
  id: 'top-customers',
  name: 'Top customers',
  returns: 'table',
  query: async () => ({
    columns: [
      { key: 'name', label: 'Customer', type: 'string' as const },
      { key: 'plan', label: 'Plan', type: 'string' as const },
      { key: 'revenue', label: 'Revenue', type: 'number' as const },
    ],
    rows: [
      { name: 'Acme', plan: 'Enterprise', revenue: 182000 },
      { name: 'Globex', plan: 'Business', revenue: 94500 },
      { name: 'Initech', plan: 'Business', revenue: 61200 },
      { name: 'Hooli', plan: 'Starter', revenue: 12900 },
    ],
  }),
});
const events = defineDataSource({
  id: 'events',
  name: 'Recent events',
  returns: 'table',
  query: async () => ({
    columns: [
      { key: 'message', label: 'Event', type: 'string' as const },
      { key: 'at', label: 'When', type: 'date' as const },
    ],
    rows: Array.from({ length: 2000 }, (_, i) => ({
      message: `Deploy ${2000 - i} finished`,
      at: new Date(Date.UTC(2026, 11, 9, 20) - i * 3_600_000).toISOString(),
    })),
  }),
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Lists',
  layout: {
    lg: [
      { i: 'customers', x: 0, y: 0, w: 4, h: 5 },
      { i: 'events', x: 4, y: 0, w: 4, h: 7 },
    ],
  },
  widgets: [
    {
      id: 'customers',
      type: 'list',
      title: 'Top customers',
      queries: [{ slot: 'items', dataSourceId: 'top-customers' }],
      options: { compact: true },
    },
    {
      id: 'events',
      type: 'list',
      title: '2,000 events',
      queries: [{ slot: 'items', dataSourceId: 'events' }],
    },
  ],
};

const meta = preview.meta({
  title: 'Widgets/List',
  component: Dashboard,
  args: { dashboard, widgetTypes: [list], dataSources: [topCustomers, events], canEdit: false },
  parameters: {
    docs: {
      description: {
        component:
          'The list from `@tileloom/widgets/list`: one line per row, an optional second line and a value on the right, picked from the columns unless the options name them. The events list has 2,000 items and renders only the ones in view.',
      },
    },
  },
});

export default meta;

export const Lists = meta.story({});
