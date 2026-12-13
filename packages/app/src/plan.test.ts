import { describe, expect, it } from 'vitest';
import { runPlan } from './plan';

type Deal = { id: string; name: string; amount: number; stage: string; closed?: string | null };
const deals: Deal[] = [
  { id: '1', name: 'Acme renewal', amount: 500, stage: 'won', closed: '2026-01-10' },
  { id: '2', name: 'Globex pilot', amount: 900, stage: 'open', closed: null },
  { id: '3', name: 'Acme expansion', amount: 300, stage: 'open' },
  { id: '4', name: 'Initech', amount: 900, stage: 'lost', closed: '2026-02-01' },
];
const ids = (rows: Deal[]) => rows.map((row) => row.id);

describe('runPlan', () => {
  it('filters by value, by list and by range, all of which must hold', () => {
    expect(ids(runPlan(deals, { where: { stage: 'open' } }).rows)).toEqual(['2', '3']);
    expect(ids(runPlan(deals, { where: { stage: { in: ['won', 'lost'] } } }).rows)).toEqual([
      '1',
      '4',
    ]);
    expect(ids(runPlan(deals, { where: { amount: { gte: 400, lte: 900 } } }).rows)).toEqual([
      '1',
      '2',
      '4',
    ]);
    expect(ids(runPlan(deals, { where: { stage: 'open', amount: { gte: 400 } } }).rows)).toEqual([
      '2',
    ]);
  });

  it('a range never matches a missing value', () => {
    expect(ids(runPlan(deals, { where: { closed: { gte: '2026-01-01' } } }).rows)).toEqual([
      '1',
      '4',
    ]);
  });

  it('searches the given fields without regard to case', () => {
    expect(ids(runPlan(deals, { search: 'ACME' }, ['name']).rows)).toEqual(['1', '3']);
    expect(runPlan(deals, { search: 'acme' }).rows).toEqual([]);
  });

  it('sorts by several keys, descending with a dash, missing values last', () => {
    expect(ids(runPlan(deals, { sort: ['-amount', 'name'] }).rows)).toEqual(['2', '4', '1', '3']);
    expect(ids(runPlan(deals, { sort: ['closed'] }).rows)).toEqual(['1', '4', '2', '3']);
    expect(ids(runPlan(deals, { sort: ['-closed'] }).rows)).toEqual(['4', '1', '2', '3']);
  });

  it('returns one page and the total before paging, without reordering the input', () => {
    const page = runPlan(deals, { sort: ['-amount'], offset: 1, limit: 2 });
    expect(page.total).toBe(4);
    expect(ids(page.rows)).toEqual(['4', '1']);
    expect(ids(deals)).toEqual(['1', '2', '3', '4']);
  });
});
