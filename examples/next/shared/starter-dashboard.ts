// The same in every tileloom example (examples/*/shared). Nothing here is specific to a framework.
import { bind, bindVariable, type Dashboard } from '@tileloom/core';
import { CATEGORIES } from './catalog.ts';

// Every data tile reads the two filters above the grid.
const filters = {
  category: bindVariable('category'),
  from: bindVariable('period.from'),
  to: bindVariable('period.to'),
};

/** What a store sees until someone saves a dashboard of their own. */
export const starterDashboard: Dashboard = {
  version: 2,
  title: 'Store overview',
  variables: [
    {
      name: 'category',
      type: 'select',
      label: 'Category',
      default: 'all',
      options: CATEGORIES.map((category) => ({ ...category })),
    },
    {
      name: 'period',
      type: 'dateRange',
      label: 'Period',
      default: { from: '2026-11-01', to: '2026-11-30' },
    },
  ],
  layout: {
    lg: [
      { i: 'revenue', x: 0, y: 0, w: 4, h: 3 },
      { i: 'items', x: 4, y: 0, w: 8, h: 6 },
      { i: 'products', x: 0, y: 3, w: 4, h: 5 },
      { i: 'log-sale', x: 4, y: 6, w: 4, h: 7 },
    ],
  },
  widgets: [
    {
      id: 'revenue',
      type: 'kpi',
      title: 'Revenue',
      // `bind('storeId')` reads the store from the page's context, so one saved dashboard works
      // for every store.
      queries: [
        {
          slot: 'value',
          dataSourceId: 'revenue',
          params: { storeId: bind('storeId'), ...filters },
        },
      ],
    },
    {
      id: 'items',
      type: 'line',
      title: 'Items sold per day',
      options: { area: true },
      queries: [
        {
          slot: 'primary',
          dataSourceId: 'items-per-day',
          params: { storeId: bind('storeId'), ...filters },
        },
      ],
    },
    {
      id: 'products',
      type: 'list',
      title: 'Top products',
      queries: [
        {
          slot: 'items',
          dataSourceId: 'top-products',
          params: { storeId: bind('storeId'), ...filters, limit: 5 },
        },
      ],
    },
    {
      id: 'log-sale',
      type: 'form',
      title: 'Log a sale',
      queries: [],
      // Written out: `options` is typed as plain JSON.
      options: { action: 'log-sale', inputs: { storeId: { $ctx: 'storeId' } } },
    },
  ],
};
