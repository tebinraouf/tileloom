import { Dashboard, defineDataSource, type DashboardJson } from '@tileloom/react';
import type { ReactNode } from 'react';
import preview from '../../../.storybook/preview';
import { ChartBody, defaultChartLabels, plottedOf } from './charts/cartesian';
import type { LoadECharts } from './charts/EChart';
import { bar, createBarWidget } from './bar';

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

// Arabic categories and series names, one mixed with Latin text. The profit has values below
// zero.
const regionalSeries = (name: string, values: [number, number, number, number]) => ({
  key: name,
  label: name,
  points: [
    ['الشمال', values[0]],
    ['الجنوب', values[1]],
    ['الشرق', values[2]],
    ['West', values[3]],
  ] as [string, number][],
});
const arabicSales = defineDataSource({
  id: 'arabic-sales',
  name: 'Sales by region, Arabic names',
  returns: 'series',
  query: async () => ({
    x: { type: 'string' as const, label: 'المنطقة' },
    series: [
      regionalSeries('مبيعات Q1', [48200, 39100, 27600, 52300]),
      regionalSeries('المتاجر', [21000, 30500, 18900, 24400]),
    ],
  }),
});
const arabicProfit = defineDataSource({
  id: 'arabic-profit',
  name: 'Profit by region, Arabic names',
  returns: 'series',
  query: async () => ({
    x: { type: 'string' as const, label: 'المنطقة' },
    series: [
      regionalSeries('مبيعات Q1', [1200, -500, 700, 1500]),
      regionalSeries('المتاجر', [800, 300, -400, 900]),
    ],
  }),
});

const rtlDashboard = (title: string): DashboardJson => ({
  version: 2,
  title,
  layout: {
    lg: [
      { i: 'regions', x: 0, y: 0, w: 4, h: 6 },
      { i: 'horizontal', x: 4, y: 0, w: 4, h: 6 },
      { i: 'small', x: 8, y: 0, w: 3, h: 3 },
    ],
  },
  widgets: [
    {
      id: 'regions',
      type: 'bar',
      title: 'الأرباح حسب المنطقة',
      queries: [{ slot: 'primary', dataSourceId: 'arabic-profit' }],
    },
    {
      id: 'horizontal',
      type: 'bar',
      title: 'أفقي',
      queries: [{ slot: 'primary', dataSourceId: 'arabic-sales' }],
      options: { horizontal: true },
    },
    {
      id: 'small',
      type: 'bar',
      title: 'صغير',
      queries: [{ slot: 'primary', dataSourceId: 'arabic-sales' }],
      options: { stacked: true },
    },
  ],
});

const pages = [
  { dashboard: rtlDashboard('Latin digits'), widget: createBarWidget({ locale: 'en-US' }) },
  { dashboard: rtlDashboard('ar-EG'), widget: createBarWidget({ locale: 'ar-EG' }) },
];

/**
 * In a right-to-left page, numbers keep their own direction and charts keep time running left
 * to right. Pass translated `labels` and a `locale` such as `ar-EG` or `he-IL` to match your
 * app.
 */
export const RightToLeft = meta.story({
  name: 'Right to left',
  args: { dataSources: [arabicSales, arabicProfit] },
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

// The plot area while ECharts downloads and after the download failed (decision 196), drawn
// with a stand-in for the chart's import(). The box is about the plot area of the smallest tile.
const pending: LoadECharts = () => new Promise(() => {});
const failed: LoadECharts = () => Promise.reject(new Error('Story: the download failed'));
const sample = plottedOf([
  {
    x: { type: 'string', label: 'Month' },
    series: [{ key: 'revenue', label: 'Revenue', points: [['Jul', 42000]] }],
  },
]);

function PlotArea({
  load,
  labels = defaultChartLabels,
}: {
  load: LoadECharts;
  labels?: typeof defaultChartLabels;
}) {
  return (
    <div className="tl-root" style={{ width: 220, height: 120, border: '1px dashed currentColor' }}>
      <ChartBody
        option={() => ({})}
        load={load}
        plotted={sample}
        options={{ format: 'number' }}
        labels={labels}
        locale="en-US"
      />
    </div>
  );
}

const arabic = {
  ...defaultChartLabels,
  chartFailed: 'تعذّر عرض هذا المخطط. أعد تحميل الصفحة للمحاولة مرة أخرى.',
};

const states = (children: ReactNode, dir?: 'rtl') => (
  <div
    dir={dir}
    lang={dir ? 'ar' : undefined}
    style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}
  >
    {children}
  </div>
);

/** The plot area stays blank while ECharts downloads, as in a server's HTML. */
export const DrawingCodeLoading = meta.story({
  name: 'Drawing code loading',
  render: () => states(<PlotArea load={pending} />),
});

/**
 * When ECharts can't be downloaded, the plot area says so. The screen-reader table stays. Change
 * the text with `createBarWidget({ labels: { chartFailed } })`.
 */
export const DrawingCodeFailed = meta.story({
  name: 'Drawing code failed',
  render: () => states(<PlotArea load={failed} />),
});

export const DrawingCodeLoadingRightToLeft = meta.story({
  name: 'Drawing code loading, right to left',
  render: () => states(<PlotArea load={pending} labels={arabic} />, 'rtl'),
});

export const DrawingCodeFailedRightToLeft = meta.story({
  name: 'Drawing code failed, right to left',
  render: () => states(<PlotArea load={failed} labels={arabic} />, 'rtl'),
});
