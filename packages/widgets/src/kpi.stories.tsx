import { Dashboard, defineDataSource, type DashboardJson } from '@tileloom/react';
import preview from '../../../.storybook/preview';
import { createKpiWidget, kpi, type KpiLabels } from './kpi';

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
const balance = defineDataSource({
  id: 'balance',
  name: 'Balance',
  returns: 'scalar',
  query: async () => ({ value: -1200, previous: -1290 }),
});
const conversion = defineDataSource({
  id: 'conversion',
  name: 'Conversion rate',
  returns: 'scalar',
  query: async () => ({ value: 0.0412, previous: 0.0412 }),
});

const dashboard: DashboardJson = {
  version: 2,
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

const arabic: Partial<KpiLabels> = {
  up: 'ارتفاع',
  down: 'انخفاض',
  unchanged: 'بلا تغيير',
  comparedTo: (previous) => `مقابل ${previous}`,
  ofTarget: (share, target) => `${share} من ${target}`,
};
const hebrew: Partial<KpiLabels> = {
  up: 'עלייה',
  down: 'ירידה',
  unchanged: 'ללא שינוי',
  comparedTo: (previous) => `לעומת ${previous}`,
  ofTarget: (share, target) => `${share} מתוך ${target}`,
};

/**
 * The same cards, a balance below zero, and revenue in full in a tile two columns wide, where the
 * change line wraps. The narrow tiles are three rows high: at the minimum 2×2 the card is cut off
 * (see ROADMAP.md).
 */
const rtlDashboard = (title: string, names: [string, string, string]): DashboardJson => ({
  ...dashboard,
  title,
  layout: {
    lg: [
      { i: 'revenue', x: 0, y: 0, w: 4, h: 3 },
      { i: 'errors', x: 4, y: 0, w: 4, h: 3 },
      { i: 'balance', x: 8, y: 0, w: 2, h: 3 },
      { i: 'narrow', x: 10, y: 0, w: 2, h: 3 },
    ],
  },
  widgets: [
    { ...dashboard.widgets[0]!, title: names[0] },
    { ...dashboard.widgets[1]!, title: names[1] },
    {
      id: 'balance',
      type: 'kpi',
      title: names[2],
      queries: [{ slot: 'value', dataSourceId: 'balance' }],
    },
    {
      id: 'narrow',
      type: 'kpi',
      title: names[0],
      queries: [{ slot: 'value', dataSourceId: 'revenue' }],
    },
  ],
});

const pages = [
  {
    lang: 'en',
    dashboard: rtlDashboard('English labels', ['Revenue', 'Errors', 'Balance']),
    widget: createKpiWidget({ locale: 'en-US' }),
  },
  {
    lang: 'ar',
    dashboard: rtlDashboard('Arabic labels, Latin digits', ['الإيرادات', 'الأخطاء', 'الرصيد']),
    widget: createKpiWidget({ locale: 'en-US', labels: arabic }),
  },
  {
    lang: 'ar-EG',
    dashboard: rtlDashboard('ar-EG', ['الإيرادات', 'الأخطاء', 'الرصيد']),
    widget: createKpiWidget({ locale: 'ar-EG', labels: arabic }),
  },
  {
    lang: 'he-IL',
    dashboard: rtlDashboard('he-IL', ['הכנסות', 'שגיאות', 'יתרה']),
    widget: createKpiWidget({ locale: 'he-IL', labels: hebrew }),
  },
];

/**
 * In a right-to-left page, numbers keep their own direction and charts keep time running left
 * to right. Pass translated `labels` and a `locale` such as `ar-EG` or `he-IL` to match your
 * app.
 */
export const RightToLeft = meta.story({
  name: 'Right to left',
  args: { dataSources: [revenue, target, errors, balance] },
  render: function RightToLeftStory(args) {
    return (
      <div dir="rtl" style={{ display: 'grid', gap: '1.5rem' }}>
        {pages.map((page) => (
          <div key={page.dashboard.title} lang={page.lang}>
            <Dashboard {...args} dashboard={page.dashboard} widgetTypes={[page.widget]} />
          </div>
        ))}
      </div>
    );
  },
});
