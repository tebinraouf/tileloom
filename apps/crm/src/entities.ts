// The CRM's records and the one action on them: written once, named by the app spec in app.ts.
// Each source calls a server function in records.functions.ts.
import {
  defineAction,
  defineCatalog,
  defineEntity,
  type EntitySource,
  type HostContext,
} from '@tileloom/app';
import { FIELDS, type EntityName, type RowOf } from './fields.ts';
import {
  createRecord,
  getRecord,
  listRecords,
  markDealWon,
  updateRecord,
} from './records.functions.ts';

/** Only managers get the buttons; the server refuses a viewer's write either way. */
const managers = (_operation: string, context: HostContext) => context.role === 'manager';

function serverSource<E extends EntityName>(entity: E): EntitySource<RowOf<E>> {
  return {
    allows: managers,
    // `as never`: the plan's types allow `undefined` in `where`, which JSON drops on the way.
    list: (plan) =>
      listRecords({
        data: { entity, plan: { ...plan, limit: plan.limit ?? 50 } as never },
      }) as never,
    get: (id) => getRecord({ data: { entity, id } }) as never,
    create: (input) => createRecord({ data: { entity, input } }) as never,
    update: (id, patch) => updateRecord({ data: { entity, id, patch } }) as never,
  };
}

export const user = defineEntity({
  name: 'User',
  plural: 'Users',
  fields: FIELDS.user,
  title: 'name',
  search: ['name', 'email'],
  source: { ...serverSource('user'), create: undefined, update: undefined },
});

export const company = defineEntity({
  name: 'Company',
  plural: 'Companies',
  fields: FIELDS.company,
  title: 'name',
  search: ['name', 'domain'],
  source: serverSource('company'),
});

export const contact = defineEntity({
  name: 'Contact',
  plural: 'Contacts',
  fields: FIELDS.contact,
  title: 'name',
  search: ['name', 'email'],
  source: serverSource('contact'),
});

export const deal = defineEntity({
  name: 'Deal',
  plural: 'Deals',
  fields: FIELDS.deal,
  title: 'name',
  search: ['name'],
  source: serverSource('deal'),
});

export const activity = defineEntity({
  name: 'Activity',
  plural: 'Activities',
  fields: FIELDS.activity,
  title: 'summary',
  search: ['summary'],
  source: serverSource('activity'),
});

export const markWon = defineAction(deal, {
  label: 'Mark as won',
  description: 'Closes an open deal as won today and logs it as an activity.',
  changes: [activity],
  optimistic: () => ({ stage: 'Won' }),
  allows: (record, context) =>
    context.role === 'manager' && record.stage !== 'Won' && record.stage !== 'Lost',
  run: (record) => markDealWon({ data: { id: record.id } }),
});

export const catalog = defineCatalog({
  entities: { user, company, contact, deal, activity },
  actions: { markWon },
});
