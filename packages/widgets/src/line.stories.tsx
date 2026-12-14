import { Dashboard, defineDataSource, type DashboardJson } from '@tileloom/react';
import preview from '../../../.storybook/preview';
import { createLineWidget, line } from './line';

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
  version: 2,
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

// Arabic names, one mixed with Latin text, and values below zero.
const arabicVisits = defineDataSource({
  id: 'arabic-visits',
  name: 'Visits, Arabic names',
  returns: 'series',
  query: async () => ({
    x: { type: 'date' as const },
    series: [
      { key: 'web', label: 'الويب', points: wave(1200, 300) },
      { key: 'app', label: 'App التطبيق', points: wave(800, 200, 1.5) },
    ],
  }),
});
const quarterly = defineDataSource({
  id: 'quarterly-profit',
  name: 'Quarterly profit',
  returns: 'series',
  query: async () => ({
    x: { type: 'string' as const, label: 'الربع' },
    series: [
      {
        key: 'q1',
        label: 'مبيعات Q1',
        points: [
          ['يناير', -500],
          ['فبراير', 200],
          ['مارس', 900],
          ['أبريل', 1400],
        ] as [string, number][],
      },
      {
        key: 'returns',
        label: 'المرتجعات',
        points: [
          ['يناير', 300],
          ['فبراير', -200],
          ['مارس', 100],
          ['أبريل', 400],
        ] as [string, number][],
      },
    ],
  }),
});

const rtlDashboard = (title: string): DashboardJson => ({
  version: 2,
  title,
  layout: {
    lg: [
      { i: 'visits', x: 0, y: 0, w: 7, h: 6 },
      { i: 'profit', x: 7, y: 0, w: 5, h: 6 },
    ],
  },
  widgets: [
    {
      id: 'visits',
      type: 'line',
      title: 'الزيارات',
      queries: [{ slot: 'primary', dataSourceId: 'arabic-visits' }],
      options: { smooth: true },
    },
    {
      id: 'profit',
      type: 'line',
      title: 'الأرباح',
      queries: [{ slot: 'primary', dataSourceId: 'quarterly-profit' }],
    },
  ],
});

const pages = [
  { dashboard: rtlDashboard('Latin digits'), widget: createLineWidget({ locale: 'en-US' }) },
  { dashboard: rtlDashboard('ar-EG'), widget: createLineWidget({ locale: 'ar-EG' }) },
];

/**
 * In a right-to-left page, numbers keep their own direction and charts keep time running left
 * to right. Pass translated `labels` and a `locale` such as `ar-EG` or `he-IL` to match your
 * app.
 */
export const RightToLeft = meta.story({
  name: 'Right to left',
  args: { dataSources: [arabicVisits, quarterly] },
  render: function RightToLeftStory(args) {
    return (
      <div dir="rtl" lang="ar" style={{ display: 'grid', gap: '1.5rem' }}>
        {pages.map((page) => (
          <Dashboard
            key={page.dashboard.title}
            {...args}
            dashboard={page.dashboard}
            widgetTypes={[page.widget]}
          />
        ))}
      </div>
    );
  },
});
