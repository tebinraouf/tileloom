import { describe, expect, it, vi } from 'vitest';
import * as z from 'zod';
import { defineEntity, type EntitySource } from './entity';
import { fieldInfo } from './fields';
import { runPlan, type PlanPart } from './plan';
import { listRecords } from './records';
import { matchRoute, pathTo, resolve, resolveWhere } from './routes';

type Row = { id: string; name: string; amount: number };
const rows: Row[] = [
  { id: '1', name: 'b', amount: 3 },
  { id: '2', name: 'a', amount: 1 },
  { id: '3', name: 'c', amount: 2 },
];

function entityAnswering(answers?: PlanPart[]) {
  const list = vi.fn<EntitySource<Row>['list']>(async (plan) => runPlan(rows, plan, ['name']));
  const entity = defineEntity({
    name: 'Row',
    plural: 'Rows',
    fields: z.object({ id: z.string(), name: z.string(), amount: z.number() }),
    title: 'name',
    search: ['name'],
    source: { list, get: async () => null, ...(answers ? { answers } : {}) },
  });
  return { entity, list };
}

describe('listRecords', () => {
  const plan = { where: { amount: { gte: 2 } }, sort: ['name' as const], offset: 0, limit: 1 };

  it('sends the whole plan to a source that answers everything', async () => {
    const { entity, list } = entityAnswering();
    const page = await listRecords<Row>(entity, plan, {});
    expect(list).toHaveBeenCalledWith(plan, {});
    expect(page).toEqual({ rows: [rows[0]], total: 2 });
  });

  it('does what the source leaves out, and nothing after it at the source', async () => {
    const { entity, list } = entityAnswering(['where', 'page']);
    const page = await listRecords<Row>(entity, plan, { user: 'u' });
    // Sorting isn't answered, so paging can't be either: the source gets the filter only.
    expect(list).toHaveBeenCalledWith({ where: plan.where }, { user: 'u' });
    expect(page).toEqual({ rows: [rows[0]], total: 2 });
  });

  it("searches the entity's search fields itself when the source can't", async () => {
    const { entity, list } = entityAnswering([]);
    const page = await listRecords<Row>(entity, { search: 'C' }, {});
    expect(list).toHaveBeenCalledWith({}, {});
    expect(page.rows).toEqual([rows[2]]);
  });
});

describe('routes', () => {
  const routes = ['/deals', '/deals/:id', '/deals/new', '/deals/:id/edit', '/'].map((path) => ({
    name: path,
    path,
    title: '',
    view: { dashboard: 'x' },
  }));

  it('prefers literal segments over parameters and decodes values', () => {
    expect(matchRoute(routes, '/deals/new')?.route.path).toBe('/deals/new');
    expect(matchRoute(routes, '/deals/a%20b')).toMatchObject({
      route: { path: '/deals/:id' },
      params: { id: 'a b' },
    });
    expect(matchRoute(routes, '/deals/%E0%A4%A/edit')?.params).toEqual({ id: '%E0%A4%A' });
    expect(matchRoute(routes, '/')?.route.path).toBe('/');
    expect(matchRoute(routes, '/nope')).toBeNull();
  });

  it('fills paths and resolves bindings, leaving unset filters out', () => {
    expect(pathTo('/deals/:id/edit', { id: 'a/b' })).toBe('/deals/a%2Fb/edit');
    const values = {
      state: { owner: 'u1', empty: '' },
      context: { me: 'u2' },
      params: { id: 'd' },
    };
    expect(resolve({ $ctx: 'me' }, values)).toBe('u2');
    expect(resolve({ $param: 'id' }, values)).toBe('d');
    expect(resolve({ in: [1] }, values)).toEqual({ in: [1] });
    expect(
      resolveWhere(
        {
          ownerId: { $state: 'owner' },
          stage: { $state: 'empty' },
          closed: { $state: 'missing' },
          kind: 'Call',
          at: { $state: 'range' },
        },
        { ...values, state: { ...values.state, range: { from: '2026-01-01', to: '2026-02-01' } } },
      ),
    ).toEqual({ ownerId: 'u1', kind: 'Call', at: { gte: '2026-01-01', lte: '2026-02-01' } });
    expect(resolveWhere({ a: { $state: 'missing' } }, values)).toBeUndefined();
    expect(resolveWhere(undefined, values)).toBeUndefined();
  });
});

describe('fieldInfo', () => {
  const fields = z.object({
    companyId: z.string().meta({ ref: 'company' }),
    stage: z.enum(['Lead', 'Won']),
    amount: z.number().meta({ format: 'currency', currency: 'EUR' }),
    count: z.number(),
    closeDate: z.iso.date(),
    at: z.iso.datetime().optional(),
    email: z.email().nullable(),
    active: z.boolean(),
    note: z.string().meta({ label: 'Notes' }),
  });
  const info = (name: string) => fieldInfo(fields, name);

  it('reads kinds, labels and requiredness from the schema', () => {
    expect(info('companyId')).toMatchObject({ kind: 'ref', ref: 'company', label: 'Company' });
    expect(info('stage')).toMatchObject({ kind: 'choice', options: ['Lead', 'Won'] });
    expect(info('amount')).toMatchObject({ kind: 'currency', currency: 'EUR' });
    expect(info('count').kind).toBe('number');
    expect(info('closeDate')).toMatchObject({ kind: 'date', label: 'Close date', required: true });
    expect(info('at')).toMatchObject({ kind: 'datetime', required: false, nullable: false });
    expect(info('email')).toMatchObject({ kind: 'email', required: false, nullable: true });
    expect(info('active').kind).toBe('boolean');
    expect(info('note')).toMatchObject({ kind: 'text', label: 'Notes' });
  });
});
