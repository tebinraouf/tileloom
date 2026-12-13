// The pipeline dashboard's server side: its numbers, computed over every deal, and where the
// edited dashboard is saved.
import { createHash } from 'node:crypto';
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

/** The saved text and its revision, a hash of that text; none before the first save. */
async function readSaved(): Promise<{ text: string; revision: string } | null> {
  try {
    const text = await readFile(file, 'utf8');
    return { text, revision: createHash('sha256').update(text).digest('base64url').slice(0, 16) };
  } catch {
    return null;
  }
}

export const loadPipeline = createServerFn().handler(
  async (): Promise<{ dashboard: Dashboard; revision?: string }> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    currentSession();
    const saved = await readSaved();
    if (!saved) return { dashboard: pipelineStarter };
    // JSON.parse only: a saved dashboard is data and is never run.
    const result = saved.text.length <= LIMIT ? loadDashboard(JSON.parse(saved.text)) : null;
    return result?.ok
      ? { dashboard: result.dashboard, revision: saved.revision }
      : { dashboard: pipelineStarter, revision: saved.revision };
  },
);

let saving: Promise<unknown> = Promise.resolve();

/** Saves unless someone saved since `revision` was read: then it answers `conflict`. */
export const savePipeline = createServerFn({ method: 'POST' })
  .validator(z.object({ dashboard: z.unknown(), revision: z.string().max(64).optional() }))
  .handler(async ({ data }): Promise<{ conflict: true } | { revision: string }> => {
    requireManager();
    const result = loadDashboard(data.dashboard);
    if (!result.ok) throw new Error('That is not a dashboard tileloom can show.');
    const text = JSON.stringify(result.dashboard, null, 2);
    if (text.length > LIMIT) throw new Error('The dashboard is larger than 256 kB.');
    // One save at a time, so the revision check and the write can't interleave.
    const write = saving.then(async () => {
      if ((await readSaved())?.revision !== data.revision) return { conflict: true as const };
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, text);
      return { revision: (await readSaved())!.revision };
    });
    saving = write.catch(() => {});
    return write;
  });
