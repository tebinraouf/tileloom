import { bindVariable, type DashboardJson } from '@tileloom/react';

// Region and Period reach every tile. Search and Minimum total only reach the table.
const everywhere = {
  region: bindVariable('region'),
  from: bindVariable('period.from'),
  to: bindVariable('period.to'),
};

export const starter: DashboardJson = {
  version: 2,
  title: 'Orders',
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
    {
      name: 'period',
      type: 'dateRange',
      label: 'Period',
      default: { from: '2026-11-01', to: '2026-11-30' },
    },
    { name: 'search', type: 'text', label: 'Product' },
    // No default, so this filter starts empty and viewers can clear it.
    { name: 'minTotal', type: 'number', label: 'Minimum total' },
  ],
  layout: {
    lg: [
      { i: 'count', x: 0, y: 0, w: 4, h: 3 },
      { i: 'trend', x: 4, y: 0, w: 8, h: 5 },
      { i: 'orders', x: 0, y: 5, w: 12, h: 6 },
    ],
  },
  widgets: [
    {
      id: 'count',
      type: 'kpi',
      title: 'Orders',
      queries: [{ slot: 'value', dataSourceId: 'order-count', params: everywhere }],
    },
    {
      id: 'trend',
      type: 'line',
      title: 'Orders per day',
      queries: [{ slot: 'primary', dataSourceId: 'orders-per-day', params: everywhere }],
    },
    {
      id: 'orders',
      type: 'table',
      title: 'Matching orders',
      queries: [
        {
          slot: 'rows',
          dataSourceId: 'order-list',
          params: {
            ...everywhere,
            search: bindVariable('search'),
            // The second argument is what the data source gets while the filter is empty.
            minTotal: bindVariable('minTotal', null),
          },
        },
      ],
    },
  ],
};
