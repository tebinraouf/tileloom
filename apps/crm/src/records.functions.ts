// The server's side of every entity. Each function is an endpoint the browser can call with
// anything, so each checks its input, and every write checks the role and the record's schema.
import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import * as z from 'zod';
import { FIELDS, type EntityName } from './fields.ts';
import * as db from './server/db.ts';
import { currentSession, requireManager } from './server/session.ts';

/** An entity's schema without its id, which the server assigns. Unknown fields are dropped. */
const writable = (name: EntityName) =>
  (FIELDS[name] as unknown as z.ZodObject<{ id: z.ZodString }>).omit({ id: true });

const entity = z.enum(Object.keys(FIELDS) as [EntityName, ...EntityName[]]);
const value = z.union([z.string().max(200), z.number(), z.boolean(), z.null()]);
const condition = z.union([
  value,
  z.object({ in: z.array(value).max(100) }),
  z.object({ gte: value.optional(), lte: value.optional() }),
]);
const field = z.string().max(64);

// A list never sends more than one page: `limit` is required and capped.
const planSchema = z.object({
  where: z.record(field, condition).optional(),
  search: z.string().max(200).optional(),
  sort: z
    .array(field.regex(/^-?\w+$/))
    .max(5)
    .optional(),
  offset: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(200),
});

/** Records hold this user's view of the CRM, so no shared cache may keep them. */
const privateResponse = () => setResponseHeader('Cache-Control', 'private, no-store');

export const listRecords = createServerFn()
  .validator(z.object({ entity, plan: planSchema }))
  .handler(({ data }) => {
    privateResponse();
    currentSession();
    return db.list(data.entity, data.plan);
  });

export const getRecord = createServerFn()
  .validator(z.object({ entity, id: z.string().max(64) }))
  .handler(({ data }) => {
    privateResponse();
    currentSession();
    return db.get(data.entity, data.id);
  });

export const createRecord = createServerFn({ method: 'POST' })
  .validator(z.object({ entity, input: z.record(z.string(), z.unknown()) }))
  .handler(({ data }) => {
    requireManager();
    const input = writable(data.entity).parse(data.input);
    return db.insert(data.entity, input as never);
  });

export const updateRecord = createServerFn({ method: 'POST' })
  .validator(z.object({ entity, id: z.string().max(64), patch: z.record(z.string(), z.unknown()) }))
  .handler(({ data }) => {
    requireManager();
    const patch = writable(data.entity).partial().parse(data.patch);
    const row = db.update(data.entity, data.id, patch);
    if (!row) throw new Error(`There's no ${data.entity} ${data.id}.`);
    return row;
  });

/** Closes a deal as won and logs it, in one call so the two can't drift apart. */
export const markDealWon = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().max(64) }))
  .handler(({ data }) => {
    const session = requireManager();
    const deal = db.get('deal', data.id);
    if (!deal) throw new Error(`There's no deal ${data.id}.`);
    if (deal.stage === 'Won' || deal.stage === 'Lost') throw new Error('This deal is closed.');
    const now = new Date().toISOString();
    db.update('deal', deal.id, { stage: 'Won', closeDate: now.slice(0, 10) });
    db.insert('activity', {
      kind: 'Note',
      summary: `Marked ${deal.name} as won`,
      dealId: deal.id,
      ownerId: session.userId,
      at: now,
    });
  });
