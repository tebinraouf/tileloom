// The CRM's records, held in this server's memory. A real app keeps them in a database and
// answers the query plan there; this file stands in for one.
import { runPlan, type Page, type QueryPlan } from '@tileloom/app';
import type { EntityName, RowOf } from '../fields.ts';
import { DEFAULT_SIZES, seed } from '../seed.ts';

type AnyRow = { id: string } & Record<string, unknown>;

export const SEARCH: Record<EntityName, string[]> = {
  user: ['name', 'email'],
  company: ['name', 'domain'],
  contact: ['name', 'email'],
  deal: ['name'],
  activity: ['summary'],
};

interface Db {
  tables: Record<EntityName, AnyRow[]>;
  byId: Record<EntityName, Map<string, AnyRow>>;
  /** Matching rows, filtered and sorted, by plan: a page of the same list is then a slice. */
  cache: Map<string, AnyRow[]>;
}

const CACHE_LIMIT = 16;

// On globalThis, so a dev server's module reload keeps the seeded rows (seeding takes a second).
const holder = globalThis as { __tileloomCrm?: Db };

function db(): Db {
  if (!holder.__tileloomCrm) {
    // CRM_DEALS seeds fewer deals, for a quick test run.
    const deals = Number(process.env.CRM_DEALS) || DEFAULT_SIZES.deals;
    const seeded = seed({ ...DEFAULT_SIZES, deals });
    const tables = {
      user: seeded.users,
      company: seeded.companies,
      contact: seeded.contacts,
      deal: seeded.deals,
      activity: seeded.activities,
    } as Record<EntityName, AnyRow[]>;
    const byId = Object.fromEntries(
      Object.entries(tables).map(([name, rows]) => [
        name,
        new Map(rows.map((row) => [row.id, row])),
      ]),
    ) as Db['byId'];
    holder.__tileloomCrm = { tables, byId, cache: new Map() };
  }
  return holder.__tileloomCrm;
}

export function list<E extends EntityName>(entity: E, plan: QueryPlan<AnyRow>): Page<RowOf<E>> {
  const { tables, cache } = db();
  const { offset = 0, limit = 50, ...rest } = plan;
  const key = JSON.stringify([entity, rest.where, rest.search, rest.sort]);
  let rows = cache.get(key);
  if (!rows) {
    rows = runPlan(tables[entity], rest, SEARCH[entity]).rows;
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    cache.set(key, rows);
  }
  return { rows: rows.slice(offset, offset + limit) as RowOf<E>[], total: rows.length };
}

export function get<E extends EntityName>(entity: E, id: string): RowOf<E> | null {
  return (db().byId[entity].get(id) as RowOf<E> | undefined) ?? null;
}

export function insert<E extends EntityName>(entity: E, input: Omit<RowOf<E>, 'id'>): RowOf<E> {
  const { tables, byId, cache } = db();
  const row = { ...input, id: `${entity[0]}${tables[entity].length}` } as AnyRow;
  tables[entity].push(row);
  byId[entity].set(row.id, row);
  cache.clear();
  return row as RowOf<E>;
}

export function update<E extends EntityName>(
  entity: E,
  id: string,
  patch: Partial<RowOf<E>>,
): RowOf<E> | null {
  const { byId, cache } = db();
  const row = byId[entity].get(id);
  if (!row) return null;
  Object.assign(row, patch, { id });
  cache.clear();
  return row as RowOf<E>;
}

/** Every row of an entity, for the dashboard's totals. */
export function all<E extends EntityName>(entity: E): readonly RowOf<E>[] {
  return db().tables[entity] as RowOf<E>[];
}
