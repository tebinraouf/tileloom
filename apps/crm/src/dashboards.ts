// What the app's dashboard pages need: widgets, data sources and storage, all on the server.
import type { AppDashboards } from '@tileloom/app/react';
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
  load: () => loadPipeline(),
  save: (_name, dashboard) => savePipeline({ data: dashboard }),
};
