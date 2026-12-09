import { Dashboard, defineDataSource, type DashboardJson } from '@tileloom/react';
import preview from '../../../.storybook/preview';
import { kpi } from './kpi';

// Sample data only. A real app's data sources call its own API.
const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  query: async () => ({ value: 61930, previous: 55210, unit: 'USD', label: 'This month' }),
});
const target = defineDataSource({
  id: 'revenue-target',
  name: 'Revenue target',
  returns: 'scalar',
  query: async () => ({ value: 80000, unit: 'USD' }),
});
const errors = defineDataSource({
  id: 'errors',
  name: 'Errors',
  returns: 'scalar',
  query: async () => ({ value: 42, previous: 30, unit: 'errors', label: 'Last 24 hours' }),
});
const conversion = defineDataSource({
  id: 'conversion',
  name: 'Conversion rate',
  returns: 'scalar',
  query: async () => ({ value: 0.0412, previous: 0.0412 }),
});

const dashboard: DashboardJson = {
  version: 1,
  title: 'KPI cards',
  layout: {
    lg: [
      { i: 'revenue', x: 0, y: 0, w: 4, h: 3 },
      { i: 'errors', x: 4, y: 0, w: 4, h: 3 },
      { i: 'conversion', x: 8, y: 0, w: 4, h: 3 },
    ],
  },
  widgets: [
    {
      id: 'revenue',
      type: 'kpi',
      title: 'Revenue',
      queries: [
        { slot: 'value', dataSourceId: 'revenue' },
        { slot: 'target', dataSourceId: 'revenue-target' },
      ],
      options: { decimals: 0 },
    },
    {
      id: 'errors',
      type: 'kpi',
      title: 'Errors',
      queries: [{ slot: 'value', dataSourceId: 'errors' }],
      options: { higherIsBetter: false },
    },
    {
      id: 'conversion',
      type: 'kpi',
      title: 'Conversion',
      queries: [{ slot: 'value', dataSourceId: 'conversion' }],
      options: { format: 'percent', decimals: 1 },
    },
  ],
};

const meta = preview.meta({
  title: 'Widgets/KPI',
  component: Dashboard,
  args: {
    dashboard,
    widgetTypes: [kpi],
    dataSources: [revenue, target, errors, conversion],
    canEdit: false,
  },
  parameters: {
    docs: {
      description: {
        component:
          'The KPI card from `@tileloom/widgets`: a value, its change from `previous`, and progress toward an optional target. Revenue has a target; for errors a rise is bad, so it shows in the destructive color; conversion is unchanged.',
      },
    },
  },
});

export default meta;

export const Cards = meta.story({});
