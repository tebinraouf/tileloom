// What the app's dashboard pages need: widgets, data sources and storage, all on the server.
import type { AppDashboards } from '@tileloom/app/react';
import { DashboardConflictError } from '@tileloom/app/storage';
import { defineDataSource } from '@tileloom/core';
import { kpi } from '@tileloom/widgets';
import { bar } from '@tileloom/widgets/bar';
import { line } from '@tileloom/widgets/line';
import * as z from 'zod';
import { loadPipeline, pipelineData, savePipeline } from './dashboard.functions.ts';

const params = z.object({ ownerId: z.string().optional() });

const source = (
  id: 'open-pipeline' | 'won-revenue' | 'pipeline-by-stage' | 'won-per-month',
  name: string,
  returns: 'scalar' | 'series',
) =>
  defineDataSource({
    id,
    name,
    returns,
    paramsSchema: params,
    query: async ({ ownerId }) => {
      const result = await pipelineData({ data: { id, ownerId } });
      return result.data as never;
    },
  });

export const dashboards: AppDashboards = {
  widgetTypes: [kpi, bar, line],
  dataSources: [
    source('open-pipeline', 'Open pipeline', 'scalar'),
    source('won-revenue', 'Won revenue', 'scalar'),
    source('pipeline-by-stage', 'Pipeline by stage', 'series'),
    source('won-per-month', 'Won per month', 'series'),
  ],
  // The storage contract over server functions: revisions and conflicts, as one page name.
  storage: {
    load: () => loadPipeline(),
    save: async (_name, dashboard, { revision }) => {
      const result = await savePipeline({ data: { dashboard, revision } });
      if ('conflict' in result) throw new DashboardConflictError();
      return result;
    },
  },
};
