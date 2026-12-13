import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import { AppSpecError, defineApp } from './app';
import { defineAction, defineEntity } from './entity';
import { runPlan } from './plan';
import { defineCatalog } from './spec';

const people = [{ id: 'u1', name: 'Ada' }];
const deals = [{ id: 'd1', name: 'Pilot', ownerId: 'u1', amount: 10 }];

const catalog = defineCatalog({
  entities: {
    user: defineEntity({
      name: 'User',
      plural: 'Users',
      fields: z.object({ id: z.string(), name: z.string() }),
      title: 'name',
      source: { list: async (plan) => runPlan(people, plan), get: async () => null },
    }),
    deal: defineEntity({
      name: 'Deal',
      plural: 'Deals',
      fields: z.object({
        id: z.string(),
        name: z.string(),
        ownerId: z.string(),
        amount: z.number(),
      }),
      title: 'name',
      source: { list: async (plan) => runPlan(deals, plan), get: async () => null },
    }),
  },
});

describe('defineApp', () => {
  it('turns resources and pages into routes and navigation', () => {
    const app = defineApp(catalog, {
      title: 'CRM',
      state: { owner: { type: 'record', entity: 'user', label: 'Owner', scope: 'app', url: true } },
      resources: {
        deals: {
          entity: 'deal',
          list: { columns: ['name', 'amount'], where: { ownerId: { $state: 'owner' } } },
          detail: { fields: ['name', 'amount'] },
          form: { fields: ['name', 'amount'] },
        },
        people: { entity: 'user', list: { columns: ['name'] }, detail: { fields: ['name'] } },
      },
      pages: { home: { path: '/', title: 'Home', view: { dashboard: 'home' } } },
      nav: ['home', 'deals'],
    });
    expect(app.routes.map((route) => `${route.name} ${route.path}`)).toEqual([
      'deals.list /deals',
      'deals.detail /deals/:id',
      'deals.new /deals/new',
      'deals.edit /deals/:id/edit',
      'people.list /users',
      'people.detail /users/:id',
      'home /',
    ]);
    expect(app.nav).toEqual([
      { name: 'home', path: '/', title: 'Home' },
      { name: 'deals', path: '/deals', title: 'Deals' },
    ]);
    expect(app.routes[0]!.view).toEqual({
      list: 'deal',
      columns: ['name', 'amount'],
      where: { ownerId: { $state: 'owner' } },
    });
  });

  it('TypeScript rejects names that are not in the catalog or the spec', () => {
    // Each @ts-expect-error fails the type check if the line it marks stops being an error.
    // The specs are never run.
    const check = (run: () => void) => expect(run).toThrow(AppSpecError);
    check(() =>
      // @ts-expect-error no entity "invoice"
      defineApp(catalog, { title: 'x', resources: { a: { entity: 'invoice' } }, nav: [] }),
    );
    check(() =>
      defineApp(catalog, {
        title: 'x',
        resources: {
          // @ts-expect-error "deal" has no field "stage"
          a: { entity: 'deal', list: { columns: ['stage'] }, detail: { fields: [] } },
        },
        nav: [],
      }),
    );
    check(() =>
      defineApp(catalog, {
        title: 'x',
        resources: {
          a: {
            entity: 'deal',
            // @ts-expect-error no state named "region"
            list: { columns: [], where: { ownerId: { $state: 'region' } } },
            detail: { fields: [] },
          },
        },
        nav: [],
      }),
    );
    check(() =>
      // @ts-expect-error nav names a page that doesn't exist
      defineApp(catalog, { title: 'x', nav: ['missing'] }),
    );
  });

  it('checks a spec that arrives as JSON and lists every problem', () => {
    const json = JSON.parse(
      JSON.stringify({
        title: 'x',
        state: { region: { type: 'record', entity: 'region', label: 'R', scope: 'app' } },
        resources: {
          deals: {
            entity: 'deal',
            list: {
              columns: ['name', 'stage'],
              sort: ['-stage'],
              where: { ownerId: { $state: 'nope' } },
            },
            detail: {
              fields: ['name'],
              related: [
                { entity: 'user', by: 'dealId', columns: ['name'] },
                { entity: 'task', by: 'x', columns: [] },
              ],
            },
            form: { fields: ['title'] },
          },
        },
        pages: {
          deals: { path: 'deals', title: 'D', view: { list: 'invoice', columns: [] } },
          other: { path: '/deals', title: 'D', view: { detail: 'deal', fields: ['x'] } },
          edit: { path: '/e', title: 'E', view: { form: 'deal', fields: ['y'] } },
        },
        nav: ['ghost'],
      }),
    );
    let error: AppSpecError | undefined;
    try {
      defineApp(catalog, json);
    } catch (caught) {
      error = caught as AppSpecError;
    }
    expect(error?.problems).toEqual([
      'state.region: no entity named "region".',
      'resources.deals.list.columns: "deal" has no field "stage".',
      'resources.deals.list.sort: "deal" has no field "stage".',
      'resources.deals.list.where.ownerId: no state named "nope".',
      'resources.deals.detail.related[0]: "user" has no field "dealId".',
      'resources.deals.detail.related[1]: no entity named "task".',
      'resources.deals.form.fields: "deal" has no field "title".',
      'pages.deals.view: no entity named "invoice".',
      'pages.deals: a resource has the same name.',
      'pages.other.view.fields: "deal" has no field "x".',
      'pages.edit.view.fields: "deal" has no field "y".',
      'deals: path must start with "/".',
      'other: path "/deals" is used twice.',
      'nav: no page or resource named "ghost".',
    ]);
    expect(error?.message).toContain('14 problem(s)');
  });

  it('checks actions by entity, in types and at runtime', () => {
    const user = catalog.entities.user;
    const rename = defineAction(user, {
      label: 'Rename',
      description: 'Renames a user.',
      run: async () => {},
    });
    const stray = defineAction(defineEntity({ ...user, name: 'Other' }), {
      label: 'Stray',
      description: 'On an entity outside the catalog.',
      run: async () => {},
    });
    const withActions = defineCatalog({ ...catalog, actions: { rename, stray } });
    const resource = (actions: string[]) => ({
      deals: { entity: 'deal', list: { columns: [] }, detail: { fields: [], actions } },
    });
    expect(() =>
      defineApp(withActions, {
        title: 'x',
        resources: {
          deals: {
            entity: 'deal',
            list: { columns: [] },
            // @ts-expect-error "rename" is an action on users, not deals
            detail: { fields: [], actions: ['rename'] },
          },
        },
        nav: [],
      }),
    ).toThrow(AppSpecError);
    let error: AppSpecError | undefined;
    try {
      defineApp(
        withActions,
        JSON.parse(
          JSON.stringify({ title: 'x', resources: resource(['rename', 'nope']), nav: [] }),
        ),
      );
    } catch (caught) {
      error = caught as AppSpecError;
    }
    expect(error?.problems).toEqual([
      "actions.stray: names an entity that isn't in the catalog.",
      'resources.deals.detail.actions: "rename" isn\'t an action on "deal".',
      'resources.deals.detail.actions: no action named "nope".',
    ]);
  });
});
