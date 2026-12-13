// The pipeline dashboard's server side: its numbers, computed over every deal, and where the
// edited dashboard is saved.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { loadDashboard, type Dashboard, type ShapedResult } from '@tileloom/core';
import * as z from 'zod';
import { all } from './server/db.ts';
import { currentSession, requireManager } from './server/session.ts';
import { pipelineStarter } from './pipeline-starter.ts';

const STAGES = ['Lead', 'Qualified', 'Proposal', 'Won', 'Lost'] as const;
const OPEN = new Set<string>(['Lead', 'Qualified', 'Proposal']);

const metric = z.enum(['open-pipeline', 'won-revenue', 'pipeline-by-stage', 'won-per-month']);

/** One tile's numbers. `ownerId` narrows to one owner; without it every deal counts. */
export const pipelineData = createServerFn()
  .validator(z.object({ id: metric, ownerId: z.string().max(64).optional() }))
  .handler(({ data }): ShapedResult => {
    setResponseHeader('Cache-Control', 'private, no-store');
    currentSession();
    const deals = all('deal').filter((deal) => !data.ownerId || deal.ownerId === data.ownerId);
    if (data.id === 'open-pipeline' || data.id === 'won-revenue') {
      const counts = (stage: string) =>
        data.id === 'won-revenue' ? stage === 'Won' : OPEN.has(stage);
      const value = deals.reduce((sum, deal) => (counts(deal.stage) ? sum + deal.amount : sum), 0);
      return { shape: 'scalar', data: { value, unit: 'USD' } };
    }
    if (data.id === 'pipeline-by-stage') {
      const totals = new Map<string, number>(STAGES.map((stage) => [stage, 0]));
      for (const deal of deals) totals.set(deal.stage, totals.get(deal.stage)! + deal.amount);
      return {
        shape: 'series',
        data: {
          x: { type: 'string' },
          series: [{ key: 'amount', label: 'Amount', points: [...totals] }],
        },
      };
    }
    const months = new Map<string, number>();
    for (const deal of deals) {
      if (deal.stage !== 'Won') continue;
      const month = `${deal.closeDate.slice(0, 7)}-01`;
      months.set(month, (months.get(month) ?? 0) + deal.amount);
    }
    return {
      shape: 'series',
      data: {
        x: { type: 'date' },
        series: [
          { key: 'won', label: 'Won', points: [...months].sort(([a], [b]) => (a < b ? -1 : 1)) },
        ],
      },
    };
  });

const file = path.resolve(process.env.DASHBOARD_FILE || 'data/pipeline.json');
const LIMIT = 256 * 1024;

export const loadPipeline = createServerFn().handler(async (): Promise<Dashboard> => {
  setResponseHeader('Cache-Control', 'private, no-store');
  currentSession();
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    return pipelineStarter;
  }
  // JSON.parse only: a saved dashboard is data and is never run.
  const result = text.length <= LIMIT ? loadDashboard(JSON.parse(text)) : null;
  return result?.ok ? result.dashboard : pipelineStarter;
});

export const savePipeline = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    requireManager();
    const result = loadDashboard(data);
    if (!result.ok) throw new Error('That is not a dashboard tileloom can show.');
    const text = JSON.stringify(result.dashboard, null, 2);
    if (text.length > LIMIT) throw new Error('The dashboard is larger than 256 kB.');
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
  });
