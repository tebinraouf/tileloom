import { bind, type Dashboard } from '@tileloom/core';

// Every tile follows the app's Owner filter: the app passes its shared state to the dashboard
// as context, so `bind('owner')` reads the owner picked on any page. With none picked it is '',
// and the server counts every owner.
const params = { ownerId: bind('owner', '') };

/** What the pipeline page shows until a manager saves their own layout. */
export const pipelineStarter: Dashboard = {
  version: 2,
  title: 'Deals by stage and month',
  layout: {
    lg: [
      { i: 'open', x: 0, y: 0, w: 3, h: 3 },
      { i: 'won', x: 3, y: 0, w: 3, h: 3 },
      { i: 'stages', x: 6, y: 0, w: 6, h: 6 },
      { i: 'months', x: 0, y: 3, w: 6, h: 6 },
    ],
  },
  widgets: [
    {
      id: 'open',
      type: 'kpi',
      title: 'Open pipeline',
      queries: [{ slot: 'value', dataSourceId: 'open-pipeline', params }],
    },
    {
      id: 'won',
      type: 'kpi',
      title: 'Won',
      queries: [{ slot: 'value', dataSourceId: 'won-revenue', params }],
    },
    {
      id: 'stages',
      type: 'bar',
      title: 'Amount by stage',
      queries: [{ slot: 'primary', dataSourceId: 'pipeline-by-stage', params }],
    },
    {
      id: 'months',
      type: 'line',
      title: 'Won per month',
      queries: [{ slot: 'primary', dataSourceId: 'won-per-month', params }],
    },
  ],
};
