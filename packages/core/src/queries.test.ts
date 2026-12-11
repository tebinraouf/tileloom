import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import * as z from 'zod';
import { bind, bindVariable, type Params } from './bindings';
import type { Dashboard, DashboardVariable } from './dashboard';
import { defineDataSource, type QueryContext } from './data-sources';
import { dashboardQueries } from './queries';
import { InvalidParamsError } from './query';
import { DuplicateIdError } from './registry';

const revenueQuery = vi.fn(async ({ storeId }: { storeId: string }, _context: QueryContext) => ({
  value: storeId === 'a' ? 100 : 200,
}));
const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: z.object({ storeId: z.string(), currency: z.string().default('USD') }),
  query: revenueQuery,
});
const orders = defineDataSource({
  id: 'orders',
  name: 'Orders',
  returns: 'table',
  query: async (params: Record<string, unknown>) => ({
    columns: [{ key: 'params', label: 'Params', type: 'string' as const }],
    rows: [{ params: JSON.stringify(params) }],
  }),
});
const dataSources = [revenue, orders];

const variables: DashboardVariable[] = [
  { name: 'search', type: 'text' },
  { name: 'limit', type: 'number', default: 10 },
  { name: 'floor', type: 'number' },
  {
    name: 'region',
    type: 'select',
    default: 'north',
    options: [{ value: 'north' }, { value: 'south' }],
  },
  { name: 'period', type: 'dateRange', default: { from: '2026-11-01', to: '2026-11-30' } },
];

/** A dashboard with one widget per list of queries, each query given as `[dataSourceId, params]`. */
function dashboardWith(widgets: [string, Params?][][], extra: Partial<Dashboard> = {}): Dashboard {
  return {
    version: 2,
    layout: { lg: widgets.map((_, index) => ({ i: `w${index}`, x: 0, y: index, w: 4, h: 2 })) },
    widgets: widgets.map((queries, index) => ({
      id: `w${index}`,
      type: 'kpi',
      queries: queries.map(([dataSourceId, params], slot) => ({
        slot: `s${slot}`,
        dataSourceId,
        ...(params && { params }),
      })),
    })),
    ...extra,
  };
}

const keys = (...args: Parameters<typeof dashboardQueries>) =>
  dashboardQueries(...args).map((query) => query.queryKey);

describe('dashboardQueries', () => {
  it('lists one request per query, in widget order, under the key <Dashboard> uses', () => {
    const queries = dashboardQueries(
      dashboardWith([[['revenue', { storeId: 'a' }]], [['orders'], ['revenue', { storeId: 'b' }]]]),
      { dataSources },
    );
    expect(queries.map(({ queryKey, dataSourceId }) => ({ queryKey, dataSourceId }))).toEqual([
      { queryKey: ['tileloom', 'revenue', { storeId: 'a' }], dataSourceId: 'revenue' },
      { queryKey: ['tileloom', 'orders', {}], dataSourceId: 'orders' },
      { queryKey: ['tileloom', 'revenue', { storeId: 'b' }], dataSourceId: 'revenue' },
    ]);
  });

  it('keys by the params before the schema fills its defaults, and runs with them filled', async () => {
    revenueQuery.mockClear();
    const [query] = dashboardQueries(dashboardWith([[['revenue', { storeId: 'a' }]]]), {
      dataSources,
      context: { tenant: 't1' },
    });
    expect(query!.queryKey).toEqual(['tileloom', 'revenue', { storeId: 'a' }]);
    expect(revenueQuery).not.toHaveBeenCalled();
    await expect(query!.queryFn()).resolves.toEqual({ shape: 'scalar', data: { value: 100 } });
    expect(revenueQuery).toHaveBeenCalledWith(
      { storeId: 'a', currency: 'USD' },
      { signal: expect.any(AbortSignal), context: { tenant: 't1' } },
    );
  });

  it('passes the signal it is called with to the data source', async () => {
    revenueQuery.mockClear();
    const [query] = dashboardQueries(dashboardWith([[['revenue', { storeId: 'a' }]]]), {
      dataSources,
    });
    const controller = new AbortController();
    await query!.queryFn({ signal: controller.signal });
    expect(revenueQuery.mock.calls[0]![1].signal).toBe(controller.signal);
    controller.abort();
    await expect(query!.queryFn({ signal: controller.signal })).rejects.toThrow();
  });

  it('rejects with what executeQuery rejects with', async () => {
    const [query] = dashboardQueries(dashboardWith([[['revenue', { storeId: 5 }]]]), {
      dataSources,
    });
    await expect(query!.queryFn()).rejects.toBeInstanceOf(InvalidParamsError);
  });

  it('lists two widgets that ask the same thing once, whatever order the params are in', () => {
    const queries = keys(
      dashboardWith([
        [['orders', { region: 'north', page: { size: 10, from: 0 } }]],
        [
          ['orders', { page: { from: 0, size: 10 }, region: 'north' }],
          ['orders', { region: 'south', page: { size: 10, from: 0 } }],
        ],
      ]),
      { dataSources },
    );
    expect(queries).toEqual([
      ['tileloom', 'orders', { region: 'north', page: { size: 10, from: 0 } }],
      ['tileloom', 'orders', { region: 'south', page: { size: 10, from: 0 } }],
    ]);
  });

  it('resolves context bindings, and counts two that resolve alike as one', () => {
    const dashboard = dashboardWith([
      [['revenue', { storeId: bind('store.id') }]],
      [['revenue', { storeId: 'a' }]],
      [['revenue', { storeId: bind('fallback', 'c') }]],
    ]);
    expect(keys(dashboard, { dataSources, context: { store: { id: 'a' } } })).toEqual([
      ['tileloom', 'revenue', { storeId: 'a' }],
      ['tileloom', 'revenue', { storeId: 'c' }],
    ]);
  });

  it('resolves variable bindings from the declared defaults', () => {
    const dashboard = dashboardWith(
      [
        [
          [
            'orders',
            {
              search: bindVariable('search'),
              limit: bindVariable('limit'),
              region: bindVariable('region'),
              from: bindVariable('period.from'),
              period: bindVariable('period'),
            },
          ],
        ],
      ],
      { variables },
    );
    expect(keys(dashboard, { dataSources })).toEqual([
      [
        'tileloom',
        'orders',
        {
          // A text variable without a default starts empty.
          search: '',
          limit: 10,
          region: 'north',
          from: '2026-11-01',
          period: { from: '2026-11-01', to: '2026-11-30' },
        },
      ],
    ]);
  });

  it('lets initialVariables win where they fit, and ignores the rest', () => {
    const dashboard = dashboardWith(
      [
        [
          [
            'orders',
            {
              search: bindVariable('search'),
              limit: bindVariable('limit'),
              region: bindVariable('region'),
              period: bindVariable('period'),
            },
          ],
        ],
      ],
      { variables },
    );
    const options = {
      dataSources,
      initialVariables: {
        search: 'tea',
        // Not a number, not an option, not declared: each falls back to the default.
        limit: 'ten',
        region: 'west',
        nope: 1,
        // Only the two ends of a range reach the key.
        period: { from: '2026-12-01', to: '2026-12-02', extra: true },
      } as never,
    };
    expect(keys(dashboard, options)).toEqual([
      [
        'tileloom',
        'orders',
        {
          search: 'tea',
          limit: 10,
          region: 'north',
          period: { from: '2026-12-01', to: '2026-12-02' },
        },
      ],
    ]);
  });

  it('reads initialVariables by own key, so nothing inherited is taken for a value', () => {
    const dashboard = dashboardWith(
      [[['orders', { a: bindVariable('constructor'), b: bindVariable('toString', 'none') }]]],
      {
        variables: [
          { name: 'constructor', type: 'text' },
          { name: 'toString', type: 'number' },
        ],
      },
    );
    for (const initialVariables of [undefined, {}, Object.create({ constructor: 'x' })]) {
      expect(keys(dashboard, { dataSources, initialVariables })).toEqual([
        ['tileloom', 'orders', { a: '', b: 'none' }],
      ]);
    }
    expect(
      keys(dashboard, { dataSources, initialVariables: { constructor: 'own', toString: 3 } }),
    ).toEqual([['tileloom', 'orders', { a: 'own', b: 3 }]]);
  });

  it('leaves out a query that waits for a context value or a variable', () => {
    const dashboard = dashboardWith(
      [
        [['revenue', { storeId: bind('storeId') }]],
        [['orders', { floor: bindVariable('floor') }]],
        [['orders', { floor: bindVariable('floor', 0) }]],
      ],
      { variables },
    );
    expect(keys(dashboard, { dataSources })).toEqual([['tileloom', 'orders', { floor: 0 }]]);
    expect(
      keys(dashboard, { dataSources, context: { storeId: 'a' }, initialVariables: { floor: 2 } }),
    ).toEqual([
      ['tileloom', 'revenue', { storeId: 'a' }],
      ['tileloom', 'orders', { floor: 2 }],
    ]);
    // Present but undefined counts as missing, as it does in the browser.
    expect(keys(dashboard, { dataSources, context: { storeId: undefined } })).toHaveLength(1);
  });

  it('leaves out a query whose data source is not in the list', () => {
    const dashboard = dashboardWith([[['revenue', { storeId: 'a' }], ['gone'], ['__proto__']]]);
    expect(keys(dashboard, { dataSources })).toEqual([['tileloom', 'revenue', { storeId: 'a' }]]);
    expect(keys(dashboard, { dataSources: [] })).toEqual([]);
  });

  it('gives an empty list for a dashboard without widgets, or without queries', () => {
    expect(dashboardQueries(dashboardWith([]), { dataSources })).toEqual([]);
    expect(dashboardQueries(dashboardWith([[]]), { dataSources })).toEqual([]);
  });

  it.each([
    ['null', null],
    ['a string', 'dashboard'],
    ['no version', { layout: { lg: [] }, widgets: [] }],
    ['a newer version', { ...dashboardWith([[['orders']]]), version: 99 }],
    ['a bad layout', { ...dashboardWith([[['orders']]]), layout: 'nowhere' }],
    [
      'a bad variable',
      dashboardWith([[['orders']]], { variables: [{ name: '1st', type: 'text' }] }),
    ],
  ])('gives an empty list for an invalid dashboard: %s', (_name, dashboard) => {
    expect(dashboardQueries(dashboard as never, { dataSources })).toEqual([]);
  });

  it('migrates a version 1 dashboard first', () => {
    const v1 = { ...dashboardWith([[['revenue', { storeId: bind('storeId') }]]]), version: 1 };
    expect(keys(v1 as never, { dataSources, context: { storeId: 'a' } })).toEqual([
      ['tileloom', 'revenue', { storeId: 'a' }],
    ]);
  });

  it('takes a context or initialVariables that is not an object as empty', () => {
    const dashboard = dashboardWith(
      [[['orders', { limit: bindVariable('limit'), store: bind('store', 'none') }]]],
      { variables },
    );
    for (const value of [null, 'text', 5, [1, 2]]) {
      expect(
        keys(dashboard, { dataSources, context: value as never, initialVariables: value as never }),
      ).toEqual([['tileloom', 'orders', { limit: 10, store: 'none' }]]);
    }
  });

  it('leaves out a query whose key cannot be written as JSON', () => {
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    const dashboard = dashboardWith([[['orders', { a: bind('a') }]], [['orders', { b: 1 }]]]);
    for (const a of [10n, loop]) {
      expect(keys(dashboard, { dataSources, context: { a } })).toEqual([
        ['tileloom', 'orders', { b: 1 }],
      ]);
    }
  });

  it('does not sort the keys of a value that is not a plain object', () => {
    class Point {
      constructor(
        readonly y: number,
        readonly x: number,
      ) {}
    }
    const dashboard = dashboardWith([[['orders', { at: bind('at') }]]]);
    const [query] = dashboardQueries(dashboard, { dataSources, context: { at: new Point(1, 2) } });
    expect(query!.queryKey[2].at).toBeInstanceOf(Point);
  });

  it('throws for two data sources with one id, as <Dashboard> does', () => {
    expect(() => dashboardQueries(dashboardWith([]), { dataSources: [revenue, revenue] })).toThrow(
      DuplicateIdError,
    );
  });
});

// The dashboard, `context` and `initialVariables` are data: saved JSON, a session, a URL.
describe('dashboardQueries with untrusted input', () => {
  const hostileName = fc.constantFrom(
    '__proto__',
    'constructor',
    'prototype',
    'toString',
    'hasOwnProperty',
    'valueOf',
  );
  const name = fc.oneof(fc.stringMatching(/^[a-z]{1,4}$/), hostileName);
  const anything = fc.anything({ withBigInt: true, withDate: true, withNullPrototype: true });
  const bag = fc.oneof(anything, fc.dictionary(name, anything, { maxKeys: 6 }));

  const literal = fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null));
  const param = fc.oneof(
    literal,
    name.map((key) => bind(key)),
    fc.tuple(name, literal).map(([key, fallback]) => bind(key, fallback)),
    name.map((key) => bindVariable(key)),
    fc.tuple(name, literal).map(([key, fallback]) => bindVariable(key, fallback)),
  );
  const declared = fc.uniqueArray(
    fc.oneof(
      fc.record({ name, type: fc.constant('text' as const) }),
      fc.record({ name, type: fc.constant('number' as const), default: fc.integer() }),
      fc.record({ name, type: fc.constant('dateRange' as const) }),
    ),
    { selector: (variable) => variable.name, maxLength: 4 },
  );
  const generated = fc
    .tuple(
      fc.array(
        fc.array(
          fc.tuple(
            fc.oneof(fc.constantFrom('revenue', 'orders', 'gone'), hostileName),
            fc.dictionary(name, param, { maxKeys: 4 }),
          ),
          { maxLength: 3 },
        ),
        { maxLength: 4 },
      ),
      declared,
      fc.constantFrom(1, 2),
    )
    .map(([widgets, variables, version]) => ({
      ...dashboardWith(widgets, version === 2 ? { variables } : {}),
      version,
    }));

  it('never throws, whatever the dashboard, the context and the starting values are', () => {
    fc.assert(
      fc.property(fc.oneof(anything, generated), bag, bag, (dashboard, context, initial) => {
        const queries = dashboardQueries(dashboard as never, {
          dataSources,
          context: context as never,
          initialVariables: initial as never,
        });
        expect(Array.isArray(queries)).toBe(true);
      }),
    );
  });

  it('lists only registered data sources, each key once, and never touches Object.prototype', () => {
    const before = Object.getOwnPropertyNames(Object.prototype);
    fc.assert(
      fc.property(generated, bag, bag, (dashboard, context, initial) => {
        const queries = dashboardQueries(dashboard as never, {
          dataSources,
          context: context as never,
          initialVariables: initial as never,
        });
        const total = dashboard.widgets.flatMap((widget) => widget.queries).length;
        expect(queries.length).toBeLessThanOrEqual(total);
        const hashes = queries.map(({ queryKey, dataSourceId }) => {
          expect(queryKey[0]).toBe('tileloom');
          expect(queryKey[1]).toBe(dataSourceId);
          expect(['revenue', 'orders']).toContain(dataSourceId);
          return JSON.stringify(queryKey);
        });
        // Key order aside, no two entries are the same request.
        expect(new Set(hashes).size).toBe(hashes.length);
        expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(before);
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      }),
    );
  });

  it('gives the same list for the same input, in the same order', () => {
    fc.assert(
      fc.property(generated, (dashboard) => {
        const context = { a: 1, b: 'two' };
        const first = keys(dashboard as never, { dataSources, context });
        const second = keys(structuredClone(dashboard) as never, { dataSources, context });
        expect(second).toEqual(first);
      }),
    );
  });
});
