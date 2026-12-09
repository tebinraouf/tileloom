import { Dashboard, defineDataSource, type DashboardJson } from '@tileloom/react';
import preview from '../../../.storybook/preview';
import { line } from './line';

// Sample data only. A real app's data sources call its own API.
const days = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 10, i + 1)));
const wave = (base: number, swing: number, phase = 0) =>
  days.map((day, i): [Date, number] => [
    day,
    Math.round(base + swing * Math.sin(i / 4 + phase) + i * base * 0.01),
  ]);

const visits = defineDataSource({
  id: 'visits',
  name: 'Visits',
  returns: 'series',
  query: async () => ({
    x: { type: 'date' as const },
    series: [
      { key: 'web', label: 'Web', points: wave(1200, 300) },
      { key: 'app', label: 'App', points: wave(800, 200, 1.5) },
    ],
  }),
});
const visitsLastYear = defineDataSource({
  id: 'visits-last-year',
  name: 'Visits last year',
  returns: 'series',
  query: async () => ({
    x: { type: 'date' as const },
    series: [{ key: 'web-ly', label: 'Web last year', points: wave(1000, 250, 0.6) }],
  }),
});
const revenue = defineDataSource({
  id: 'monthly-revenue',
  name: 'Monthly revenue',
  returns: 'series',
  query: async () => ({
    x: { type: 'string' as const, label: 'Month' },
    series: [
      {
        key: 'revenue',
        label: 'Revenue',
        points: [
          ['Jul', 42000],
          ['Aug', 45500],
          ['Sep', null],
          ['Oct', 51200],
          ['Nov', 61930],
        ] as [string, number | null][],
      },
    ],
  }),
});

const dashboard: DashboardJson = {
  version: 1,
  title: 'Line charts',
  layout: {
    lg: [
      { i: 'visits', x: 0, y: 0, w: 7, h: 6 },
      { i: 'revenue', x: 7, y: 0, w: 5, h: 6 },
    ],
  },
  widgets: [
    {
      id: 'visits',
      type: 'line',
      title: 'Visits, November',
      queries: [
        { slot: 'primary', dataSourceId: 'visits' },
        { slot: 'compare', dataSourceId: 'visits-last-year' },
      ],
      options: { smooth: true },
    },
    {
      id: 'revenue',
      type: 'line',
      title: 'Revenue',
      queries: [{ slot: 'primary', dataSourceId: 'monthly-revenue' }],
      options: { area: true, format: 'currency', currency: 'USD', startAtZero: true },
    },
  ],
};

const meta = preview.meta({
  title: 'Widgets/Line chart',
  component: Dashboard,
  args: {
    dashboard,
    widgetTypes: [line],
    dataSources: [visits, visitsLastYear, revenue],
    canEdit: false,
  },
  parameters: {
    docs: {
      description: {
        component:
          'The line chart from `@tileloom/widgets/line`, drawn with ECharts. Visits has two lines and a dashed comparison from last year; revenue uses a category axis, currency format and a gap where September has no value. Colors come from the `--tl-chart-1` to `--tl-chart-5` tokens, or from the text color and a color-blind-safe fallback.',
      },
    },
  },
});

export default meta;

export const Lines = meta.story({});
