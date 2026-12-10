import { Dashboard, defineDataSource, type DashboardJson } from '@tileloom/react';
import preview from '../../../.storybook/preview';
import { bar } from './bar';

// Sample data only. A real app's data sources call its own API.
const salesByRegion = defineDataSource({
  id: 'sales-by-region',
  name: 'Sales by region',
  returns: 'series',
  query: async () => ({
    x: { type: 'string' as const, label: 'Region' },
    series: [
      {
        key: 'online',
        label: 'Online',
        points: [
          ['North', 48200],
          ['South', 39100],
          ['East', 27600],
          ['West', 52300],
        ] as [string, number][],
      },
      {
        key: 'stores',
        label: 'Stores',
        points: [
          ['North', 21000],
          ['South', 30500],
          ['East', 18900],
          ['West', 24400],
        ] as [string, number][],
      },
    ],
  }),
});
const topPages = defineDataSource({
  id: 'top-pages',
  name: 'Top pages',
  returns: 'series',
  query: async () => ({
    x: { type: 'string' as const },
    series: [
      {
        key: 'views',
        label: 'Views',
        points: [
          ['/pricing', 9120],
          ['/docs/getting-started', 7350],
          ['/blog/release-notes', 4210],
          ['/about', 1980],
        ] as [string, number][],
      },
    ],
  }),
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Bar charts',
  layout: {
    lg: [
      { i: 'regions', x: 0, y: 0, w: 4, h: 6 },
      { i: 'stacked', x: 4, y: 0, w: 4, h: 6 },
      { i: 'pages', x: 8, y: 0, w: 4, h: 6 },
    ],
  },
  widgets: [
    {
      id: 'regions',
      type: 'bar',
      title: 'Sales by region',
      queries: [{ slot: 'primary', dataSourceId: 'sales-by-region' }],
      options: { format: 'currency', currency: 'USD' },
    },
    {
      id: 'stacked',
      type: 'bar',
      title: 'Sales by region, stacked',
      queries: [{ slot: 'primary', dataSourceId: 'sales-by-region' }],
      options: { stacked: true, format: 'currency', currency: 'USD' },
    },
    {
      id: 'pages',
      type: 'bar',
      title: 'Top pages',
      queries: [{ slot: 'primary', dataSourceId: 'top-pages' }],
      options: { horizontal: true },
    },
  ],
};

const meta = preview.meta({
  title: 'Widgets/Bar chart',
  component: Dashboard,
  args: {
    dashboard,
    widgetTypes: [bar],
    dataSources: [salesByRegion, topPages],
    canEdit: false,
  },
  parameters: {
    docs: {
      description: {
        component:
          'The bar chart from `@tileloom/widgets/bar`, drawn with ECharts. The same data side by side and stacked, and horizontal bars for long category names. Colors come from the `--tl-chart-1` to `--tl-chart-5` tokens, like the line chart.',
      },
    },
  },
});

export default meta;

export const Bars = meta.story({});
