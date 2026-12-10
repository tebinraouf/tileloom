import { bindVariable, Dashboard, type DashboardJson } from '@tileloom/react';
import { kpi } from '@tileloom/widgets';
import { line } from '@tileloom/widgets/line';
import '@tileloom/react/styles.css';
import { orderCount, ordersPerDay } from './orders';

const dashboard: DashboardJson = {
  version: 2,
  title: 'Orders',
  // 1. Declare the variable. The filter bar shows one control for each entry.
  variables: [
    {
      name: 'region',
      type: 'select',
      label: 'Region',
      default: 'north',
      options: [
        { value: 'north', label: 'North' },
        { value: 'south', label: 'South' },
      ],
    },
  ],
  layout: {
    lg: [
      { i: 'count', x: 0, y: 0, w: 4, h: 3 },
      { i: 'trend', x: 4, y: 0, w: 8, h: 5 },
    ],
  },
  widgets: [
    {
      id: 'count',
      type: 'kpi',
      title: 'Orders',
      // 2. Bind a param to it. This is saved as { "$var": "region" }.
      queries: [
        { slot: 'value', dataSourceId: 'order-count', params: { region: bindVariable('region') } },
      ],
    },
    {
      id: 'trend',
      type: 'line',
      title: 'Orders per day',
      queries: [
        {
          slot: 'primary',
          dataSourceId: 'orders-per-day',
          params: { region: bindVariable('region') },
        },
      ],
    },
  ],
};

export default function App() {
  return (
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[kpi, line]}
      dataSources={[orderCount, ordersPerDay]}
      canEdit={false}
    />
  );
}
