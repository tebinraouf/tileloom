import fc from 'fast-check';
import { cleanup, render } from '@testing-library/react';
import { hashKey, QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bind,
  bindVariable,
  defineDataSource,
  type Dashboard as DashboardJson,
  type DashboardVariable,
  type JsonValue,
  type Params,
} from '@tileloom/core';
import { dashboardQueries } from '@tileloom/core/queries';
import { Dashboard } from './Dashboard';
import { defineWidgetType } from './widget-type';

// `dashboardQueries` in @tileloom/core/queries builds the keys a server fetches under, and
// `useWidgetData` here builds the keys `<Dashboard>` reads. Core can't import this package and
// its main entry has no room for the shared part, so the two are written twice (decision 147).
// These tests hold them together: fast-check generates dashboards, context and starting values,
// and every key from one side has to be a key of the other.
//
// `@tileloom/core/queries` resolves to the built packages/core/dist here, as every import of core
// in this package's tests does. After a change to packages/core/src/queries.ts, run `pnpm build`
// (or `pnpm --filter @tileloom/core build`) before these tests, or they check the old code.
// `pnpm verify` and CI build first.

const query = vi.fn(async () => ({ value: 1 }));
const dataSources = ['a', 'b'].map((id) =>
  defineDataSource({ id, name: id, returns: 'scalar', query }),
);
const widgetTypes = [
  defineWidgetType({
    type: 'kpi',
    name: 'KPI',
    inputs: { primary: { shapes: ['scalar'], max: 9 } },
    component: () => null,
  }),
];

beforeEach(() => {
  // A generated widget may ask the same thing twice, which TanStack Query remarks on.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  query.mockClear();
  vi.restoreAllMocks();
});

const HOSTILE = ['__proto__', 'constructor', 'toString', 'hasOwnProperty'] as const;
const word = fc.constantFrom('a', 'b', 'c', 'd');
const json = fc.jsonValue({ maxDepth: 2 }) as fc.Arbitrary<JsonValue>;
const literal = fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null), json);
const date = fc
  .date({ min: new Date('2020-01-01'), max: new Date('2030-12-31'), noInvalidDate: true })
  .map((value) => value.toISOString().slice(0, 10));
const range = fc
  .tuple(date, date)
  .map(([one, two]) => (one <= two ? { from: one, to: two } : { from: two, to: one }));

// The variables a generated dashboard picks from: one of each type, and a text one whose name is
// also a property every object inherits. `fits` generates values the variable can hold.
const DECLARABLE = {
  search: { type: 'text', fits: fc.oneof(word, fc.string()) },
  constructor: { type: 'text', fits: fc.oneof(word, fc.string()) },
  limit: { type: 'number', fits: fc.integer() },
  region: {
    type: 'select',
    options: [{ value: 'north' }, { value: 'south' }, { value: '3' }],
    fits: fc.constantFrom('north', 'south', '3'),
  },
  // A range with more than its two ends fits, and only the two ends are used.
  period: {
    type: 'dateRange',
    fits: fc.oneof(
      range,
      range.map((ends) => ({ ...ends, x: 1 })),
    ),
  },
} as const;
const NAMES = ['search', 'constructor', 'limit', 'region', 'period'] as const;
/** Values `name` can hold. Typed loosely: each variable's are a different type. */
const fitsOf = (name: (typeof NAMES)[number]): fc.Arbitrary<unknown> => DECLARABLE[name].fits;

// Each variable is declared five times in six, with a default two times in three. So a text
// variable without a default, which starts as '', is common, and so is one with no value.
const variables: fc.Arbitrary<DashboardVariable[]> = fc
  .tuple(
    ...NAMES.map((name) => {
      const { fits: _, ...declaration } = DECLARABLE[name];
      return fc.option(
        fc.option(fitsOf(name), { nil: undefined, freq: 3 }).map(
          (value) =>
            ({
              name,
              ...declaration,
              ...(value !== undefined && { default: value }),
            }) as DashboardVariable,
        ),
        { nil: undefined, freq: 6 },
      );
    }),
  )
  .map((declared) => declared.filter((variable) => variable !== undefined));

// Most context paths exist in most generated contexts, and the others have a fallback half of
// the time, so a query is seldom left waiting for context and its variables get to matter.
const contextPath = fc.oneof(
  { weight: 6, arbitrary: fc.constantFrom('a', 'b') },
  { weight: 1, arbitrary: fc.constantFrom('a.b', 'd.a', 'c', ...HOSTILE, 'a.__proto__') },
);
const param = fc.oneof(
  { weight: 2, arbitrary: literal },
  { weight: 1, arbitrary: contextPath.map((path) => bind(path)) },
  {
    weight: 1,
    arbitrary: fc.tuple(contextPath, literal).map(([path, fallback]) => bind(path, fallback)),
  },
  // `gone` is never declared.
  { weight: 5, arbitrary: fc.constantFrom(...NAMES).map((name) => bindVariable(name)) },
  {
    weight: 2,
    arbitrary: fc
      .tuple(fc.constantFrom(...NAMES, 'gone'), literal)
      .map(([name, fallback]) => bindVariable(name, fallback)),
  },
  {
    weight: 2,
    arbitrary: fc.constantFrom(
      bindVariable('period.from'),
      bindVariable('period.to', '2026-01-01'),
      bindVariable('gone'),
    ),
  },
);
// The same param names in different orders, so two queries often ask the same thing.
const params: fc.Arbitrary<Params> = fc.dictionary(word, param, { maxKeys: 3 });

const dashboard: fc.Arbitrary<DashboardJson> = fc
  .tuple(
    fc.array(
      fc.array(
        // `c` isn't registered: the browser keeps a key for it, and the helper leaves it out.
        fc.record(
          { dataSourceId: fc.constantFrom('a', 'a', 'b', 'b', 'c'), params },
          { requiredKeys: [] },
        ),
        { maxLength: 3 },
      ),
      { maxLength: 4 },
    ),
    variables,
    // A version 1 dashboard has no variables; loading migrates it. Now and then the dashboard
    // can't be loaded at all, and then neither side has a key.
    fc.constantFrom(1, 2, 2, 2, 2, 2, 2, 2),
    fc.constantFrom<unknown[]>([], [], [], [], [], [], [], [], [], [], [], ['nowhere']),
  )
  .map(([widgets, declared, version, damage]) => ({
    version: version as 2,
    layout: {
      lg: [
        ...widgets.map((_, index) => ({ i: `w${index}`, x: 0, y: index * 2, w: 4, h: 2 })),
        ...(damage as never[]),
      ],
    },
    widgets: widgets.map((queries, index) => ({
      id: `w${index}`,
      type: 'kpi',
      queries: queries.map((entry) => ({ slot: 'primary', dataSourceId: 'a', ...entry })),
    })),
    ...(version === 2 && { variables: declared }),
  }));

// What a host might read from a URL. For each variable, three times in four: a value that fits it
// (two in three) or one that doesn't, such as another variable's, a range that ends before it
// starts or a day that doesn't exist. Now and then a name nobody declared.
const misfit = fc.oneof(
  literal,
  ...NAMES.map(fitsOf),
  fc.constantFrom(
    'west',
    3,
    Number.NaN,
    { from: '2026-03-01', to: '2026-01-01' },
    { from: '2026-02-30', to: '2026-03-01' },
    { from: '2026-01-01' },
  ),
);
const startingValues: fc.Arbitrary<Record<string, unknown>> = fc
  .tuple(
    ...NAMES.map((name) =>
      fc.option(
        fc
          .oneof({ weight: 2, arbitrary: fitsOf(name) }, { weight: 1, arbitrary: misfit })
          .map((value) => [name, value] as const),
        { nil: undefined, freq: 4 },
      ),
    ),
    fc.option(fc.tuple(fc.constantFrom('gone', ...HOSTILE), misfit), { nil: undefined }),
  )
  // `Object.fromEntries` defines each key, so `__proto__` is an ordinary key here.
  .map((entries) => Object.fromEntries(entries.filter((entry) => entry !== undefined)));
const initialVariables = fc.oneof(
  { weight: 1, arbitrary: fc.constant(undefined) },
  { weight: 6, arbitrary: startingValues },
  // Values that are only inherited, alone and under values of the object's own. Neither side
  // may read them.
  {
    weight: 2,
    arbitrary: startingValues.map((inherited) => Object.create(inherited) as object),
  },
  {
    weight: 1,
    arbitrary: fc
      .tuple(startingValues, startingValues)
      .map(
        ([inherited, own]) =>
          Object.create(inherited, Object.getOwnPropertyDescriptors(own)) as object,
      ),
  },
  // Not an object at all.
  { weight: 1, arbitrary: json },
);
const context = fc.dictionary(
  fc.oneof(
    { weight: 6, arbitrary: fc.constantFrom('a', 'b') },
    { weight: 1, arbitrary: fc.constantFrom('c', 'd', ...HOSTILE, 'a.b') },
  ),
  fc.oneof(json, fc.constant(undefined), fc.dictionary(word, json, { maxKeys: 3 })),
  { maxKeys: 5 },
);

/** The hashes of the keys a rendered `<Dashboard>` holds for queries that can run. */
function rendered(props: {
  dashboard: DashboardJson;
  context: Record<string, unknown>;
  initialVariables: never;
}): string[] {
  const queryClient = new QueryClient();
  const view = render(
    <Dashboard
      {...props}
      widgetTypes={widgetTypes}
      dataSources={dataSources}
      queryClient={queryClient}
      canEdit={false}
    />,
  );
  const hashes = queryClient
    .getQueryCache()
    .getAll()
    // A query that waits for a value is kept under `null`, and `c` has no data source.
    .filter(({ queryKey }) => queryKey[2] !== null && queryKey[1] !== 'c')
    .map(({ queryHash }) => queryHash);
  view.unmount();
  queryClient.clear();
  return hashes.sort();
}

describe('the keys of dashboardQueries and of <Dashboard>', () => {
  it(
    'are the same keys, for any dashboard, context and starting values',
    { timeout: 120_000 },
    () => {
      let compared = 0;
      // Cases in which a declared variable's value is part of a listed key, and cases in which
      // `initialVariables` changed one.
      let fromVariable = 0;
      let fromStartingValue = 0;
      fc.assert(
        fc.property(dashboard, context, initialVariables, (json, ctx, initial) => {
          const props = { dashboard: json, context: ctx, initialVariables: initial as never };
          const list = (value: DashboardJson, starting?: never) =>
            dashboardQueries(value, { dataSources, context: ctx, initialVariables: starting })
              .map(({ queryKey }) => hashKey(queryKey))
              .sort();
          const listed = list(json, props.initialVariables);
          // One entry per cache entry: nothing is listed twice.
          expect(new Set(listed).size).toBe(listed.length);
          expect(listed).toEqual(rendered(props));
          compared += listed.length;
          const defaults = list(json);
          if (defaults.join() !== list({ ...json, variables: [] }).join()) fromVariable += 1;
          if (listed.join() !== defaults.join()) fromStartingValue += 1;
        }),
        { numRuns: 300 },
      );
      // The generators do produce queries that run, with variables in their keys and starting
      // values that change them. Without these floors a comparison of mostly empty lists, or of
      // dashboards whose variables nothing reads, would prove little: the first version of this
      // test saw `initialVariables` change a key in about one case of 200.
      // Typical counts for 300 cases are 430, 100 and 50.
      expect(compared).toBeGreaterThan(200);
      expect(fromVariable).toBeGreaterThan(60);
      expect(fromStartingValue).toBeGreaterThan(25);
      expect(query).not.toHaveBeenCalledTimes(0);
    },
  );

  // The rules both sides apply to a variable's starting value, one at a time. The property above
  // finds these too; here a change to either copy fails on the same line every run.
  describe('for a starting value', () => {
    const declared: DashboardVariable[] = [
      { name: 'search', type: 'text' },
      { name: 'constructor', type: 'text' },
      { name: 'limit', type: 'number', default: 10 },
      { name: 'region', type: 'select', options: [{ value: 'north' }, { value: 'south' }] },
      { name: 'period', type: 'dateRange', default: { from: '2026-01-01', to: '2026-01-31' } },
    ];
    const json: DashboardJson = {
      version: 2,
      variables: declared,
      layout: { lg: declared.map(({ name }, y) => ({ i: name, x: 0, y, w: 4, h: 1 })) },
      // One query per variable, so a variable without a value holds back only its own.
      widgets: declared.map(({ name }) => ({
        id: name,
        type: 'kpi',
        queries: [{ slot: 'primary', dataSourceId: 'a', params: { [name]: bindVariable(name) } }],
      })),
    };
    /** The params of the listed queries, after checking that `<Dashboard>` holds the same keys. */
    function listed(initial: unknown): Record<string, unknown>[] {
      const props = { dashboard: json, context: {}, initialVariables: initial as never };
      const queries = dashboardQueries(json, { dataSources, ...props });
      expect(queries.map(({ queryKey }) => hashKey(queryKey)).sort()).toEqual(rendered(props));
      return queries.map(({ queryKey }) => queryKey[2]);
    }
    const defaults: Record<string, unknown>[] = [
      { search: '' },
      { constructor: '' },
      { limit: 10 },
      { period: { from: '2026-01-01', to: '2026-01-31' } },
    ];

    it('uses the declared default, and an empty string for a text variable without one', () => {
      expect(listed(undefined)).toEqual(defaults);
      expect(listed({})).toEqual(defaults);
    });

    it('uses a value that fits its variable, and only the two ends of a date range', () => {
      const period = { from: '2026-02-01', to: '2026-02-28' };
      expect(
        listed({
          search: 'tea',
          constructor: 'x',
          limit: 5,
          region: 'south',
          period: { ...period, extra: true },
        }),
      ).toEqual<Record<string, unknown>[]>([
        { search: 'tea' },
        { constructor: 'x' },
        { limit: 5 },
        { region: 'south' },
        { period },
      ]);
    });

    it('falls back to the default for a value that does not fit', () => {
      expect(
        listed({
          search: 5,
          constructor: null,
          limit: 'ten',
          region: 'west',
          period: { from: '2026-03-01', to: '2026-01-01' },
        }),
      ).toEqual(defaults);
    });

    it('ignores a value that is only inherited, and anything that is not an object', () => {
      const inherited = Object.create({
        search: 'tea',
        limit: 5,
        region: 'south',
        period: { from: '2026-02-01', to: '2026-02-28' },
      }) as object;
      expect(listed(inherited)).toEqual(defaults);
      expect(listed('search=tea')).toEqual(defaults);
      expect(listed(null)).toEqual(defaults);
    });
  });

  it('keep matching when the dashboard goes through JSON, as a saved one does', () => {
    fc.assert(
      fc.property(dashboard, context, (json, ctx) => {
        const saved = JSON.parse(JSON.stringify(json)) as DashboardJson;
        const keys = (value: DashboardJson) =>
          dashboardQueries(value, { dataSources, context: ctx }).map(({ queryKey }) =>
            hashKey(queryKey),
          );
        expect(keys(saved)).toEqual(keys(json));
      }),
    );
  });

  it('lets a client filled from dashboardQueries answer every tile without a request', async () => {
    const json: DashboardJson = {
      version: 2,
      variables: [
        { name: 'region', type: 'select', options: [{ value: 'north' }, { value: 'south' }] },
        { name: 'period', type: 'dateRange' },
      ],
      layout: { lg: [{ i: 'w', x: 0, y: 0, w: 4, h: 2 }] },
      widgets: [
        {
          id: 'w',
          type: 'kpi',
          queries: [
            {
              slot: 'primary',
              dataSourceId: 'a',
              params: { store: bind('store.id'), region: bindVariable('region') },
            },
            { slot: 'primary', dataSourceId: 'b', params: { period: bindVariable('period') } },
          ],
        },
      ],
    };
    const props = {
      dashboard: json,
      context: { store: { id: 7 } },
      initialVariables: {
        region: 'south',
        period: { from: '2026-01-01', to: '2026-01-31', extra: true },
      } as never,
    };
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    const queries = dashboardQueries(json, { dataSources, ...props });
    expect(queries).toHaveLength(2);
    await Promise.all(queries.map((entry) => queryClient.prefetchQuery(entry)));
    expect(query).toHaveBeenCalledTimes(2);
    render(
      <Dashboard
        {...props}
        widgetTypes={widgetTypes}
        dataSources={dataSources}
        queryClient={queryClient}
      />,
    );
    await vi.waitFor(
      () => expect(document.querySelector('button[aria-label="Refresh"]')).not.toBeNull(),
      { timeout: 5000 },
    );
    expect(queryClient.getQueryCache().getAll()).toHaveLength(2);
    expect(query).toHaveBeenCalledTimes(2);
  });
});
