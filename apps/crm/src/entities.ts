// The CRM's records: what each one holds and where it lives. This is code, written once; the
// app spec in app.ts only names it.
import * as z from 'zod';
import {
  defineAction,
  defineCatalog,
  defineEntity,
  runPlan,
  type EntitySource,
} from '@tileloom/app';
import { seed } from './seed';

const data = seed();

// shortcut: every source reads the seeded rows in memory. The next step moves `list` and `get`
// to server functions so the browser never holds the million deals.
function memorySource<Row extends { id: string }>(
  rows: Row[],
  search: readonly (keyof Row)[],
): EntitySource<Row> {
  return {
    list: async (plan) => runPlan(rows, plan, search),
    get: async (id) => rows.find((row) => row.id === id) ?? null,
    update: async (id, patch) => {
      const row = rows.find((candidate) => candidate.id === id);
      if (!row) throw new Error(`No record ${id}.`);
      return Object.assign(row, patch);
    },
  };
}

export const user = defineEntity({
  name: 'User',
  plural: 'Users',
  fields: z.object({ id: z.string(), name: z.string(), email: z.email() }),
  title: 'name',
  search: ['name', 'email'],
  source: memorySource(data.users, ['name', 'email']),
});

export const company = defineEntity({
  name: 'Company',
  plural: 'Companies',
  fields: z.object({
    id: z.string(),
    name: z.string(),
    domain: z.string(),
    industry: z.enum(['Software', 'Retail', 'Health', 'Finance', 'Manufacturing']),
    ownerId: z.string().meta({ ref: 'user' }),
  }),
  title: 'name',
  search: ['name', 'domain'],
  source: memorySource(data.companies, ['name', 'domain']),
});

export const contact = defineEntity({
  name: 'Contact',
  plural: 'Contacts',
  fields: z.object({
    id: z.string(),
    name: z.string(),
    email: z.email(),
    title: z.string(),
    companyId: z.string().meta({ ref: 'company' }),
    ownerId: z.string().meta({ ref: 'user' }),
  }),
  title: 'name',
  search: ['name', 'email'],
  source: memorySource(data.contacts, ['name', 'email']),
});

export const deal = defineEntity({
  name: 'Deal',
  plural: 'Deals',
  fields: z.object({
    id: z.string(),
    name: z.string(),
    companyId: z.string().meta({ ref: 'company' }),
    ownerId: z.string().meta({ ref: 'user' }),
    stage: z.enum(['Lead', 'Qualified', 'Proposal', 'Won', 'Lost']),
    amount: z.number().meta({ format: 'currency' }),
    closeDate: z.iso.date(),
  }),
  title: 'name',
  search: ['name'],
  source: memorySource(data.deals, ['name']),
});

export const activity = defineEntity({
  name: 'Activity',
  plural: 'Activities',
  fields: z.object({
    id: z.string(),
    kind: z.enum(['Call', 'Email', 'Meeting', 'Note']),
    summary: z.string(),
    dealId: z.string().meta({ ref: 'deal' }),
    ownerId: z.string().meta({ ref: 'user' }),
    at: z.iso.datetime(),
  }),
  title: 'summary',
  search: ['summary'],
  source: memorySource(data.activities, ['summary']),
});

export const markWon = defineAction(deal, {
  label: 'Mark as won',
  description: 'Closes an open deal as won today and logs it as an activity.',
  changes: [activity],
  optimistic: () => ({ stage: 'Won' }),
  allows: (record) => record.stage !== 'Won' && record.stage !== 'Lost',
  run: async (record, context) => {
    const today = new Date().toISOString().slice(0, 10);
    await deal.source.update!(record.id, { stage: 'Won', closeDate: today }, context);
    data.activities.push({
      id: `a${data.activities.length}`,
      kind: 'Note',
      summary: `Marked ${record.name} as won`,
      dealId: record.id,
      ownerId: record.ownerId,
      at: new Date().toISOString(),
    });
  },
});

export const catalog = defineCatalog({
  entities: { user, company, contact, deal, activity },
  actions: { markWon },
});
