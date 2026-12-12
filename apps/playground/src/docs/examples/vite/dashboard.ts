import type { DashboardJson } from '@tileloom/react';

// The dashboard is plain JSON: which tiles exist, where they sit and what data each asks for.
export const starter: DashboardJson = {
  version: 2,
  title: 'Sales',
  layout: {
    lg: [
      { i: 'revenue', x: 0, y: 0, w: 4, h: 3 },
      { i: 'items', x: 4, y: 0, w: 8, h: 5 },
    ],
  },
  widgets: [
    {
      id: 'revenue',
      type: 'kpi',
      title: 'Revenue',
      queries: [{ slot: 'value', dataSourceId: 'revenue' }],
    },
    {
      id: 'items',
      type: 'line',
      title: 'Items sold per day',
      queries: [{ slot: 'primary', dataSourceId: 'items-per-day' }],
    },
  ],
};
