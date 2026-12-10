import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import { bind } from './bindings';
import { createDataSourceRegistry, defineDataSource } from './data-sources';
import { createDashboard, validateDashboard, type Dashboard } from './dashboard';
import { createWidgetTypeRegistry, type WidgetTypeDefinition } from './widget-types';

const line: WidgetTypeDefinition<null> = {
  type: 'line',
  name: 'Line',
  component: null,
  inputs: {
    primary: { shapes: ['series'] },
    compare: { shapes: ['series'], required: false, max: 2 },
  },
  optionsSchema: z.object({ smooth: z.boolean().default(false), color: z.string().optional() }),
};
const widgetTypes = createWidgetTypeRegistry([line]);

const orders = defineDataSource({
  id: 'orders',
  name: 'Orders',
  returns: 'series',
  query: async () => ({ x: { type: 'number' }, series: [] }),
});
const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  query: async () => ({ value: 1 }),
});
const dataSources = createDataSourceRegistry([orders, revenue]);

function dashboard(overrides: Partial<Dashboard> = {}): Dashboard {
  return {
    version: 1,
    title: 'Sales',
    layout: { lg: [{ i: 'w1', x: 0, y: 0, w: 6, h: 4 }] },
    widgets: [
      {
        id: 'w1',
        type: 'line',
        queries: [
          { slot: 'primary', dataSourceId: 'orders', params: { customerId: bind('customerId') } },
        ],
        options: { smooth: true },
        refreshInterval: 60,
      },
    ],
    ...overrides,
  };
}

describe('validateDashboard: structure', () => {
  it('accepts a valid dashboard without warnings', () => {
    const result = validateDashboard(dashboard(), { widgetTypes, dataSources });
    expect(result).toEqual({ ok: true, dashboard: dashboard(), warnings: [] });
  });

  it('accepts a minimal dashboard', () => {
    expect(validateDashboard(createDashboard()).ok).toBe(true);
    expect(createDashboard('Ops')).toEqual({
      version: 1,
      title: 'Ops',
      layout: { lg: [] },
      widgets: [],
    });
  });

  it('keeps fields it does not know about', () => {
    const input = { ...dashboard(), meta: { owner: 'team-a' } };
    input.widgets[0] = { ...input.widgets[0]!, ...{ pinned: true } };
    const result = validateDashboard(input);
    expect(result.ok && result.dashboard).toMatchObject({
      meta: { owner: 'team-a' },
      widgets: [{ pinned: true }],
    });
  });

  it('reports structural errors with JSON paths', () => {
    const input = dashboard();
    (input.layout.lg[0] as { w: number }).w = 0;
    (input.widgets[0] as { refreshInterval: number }).refreshInterval = 1;
    const result = validateDashboard(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((e) => e.path)).toEqual([
        'layout.lg[0].w',
        'widgets[0].refreshInterval',
      ]);
    }
  });

  it('accepts a dashboard refresh interval of 5 seconds or more', () => {
    for (const refreshInterval of [5, 60, 3600]) {
      const result = validateDashboard(dashboard({ refreshInterval }));
      expect(result.ok && result.dashboard.refreshInterval).toBe(refreshInterval);
    }
  });

  it.each([4, '60', Number.NaN, null])('rejects a dashboard refresh interval of %j', (value) => {
    const result = validateDashboard({ ...dashboard(), refreshInterval: value });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.path)).toEqual(['refreshInterval']);
  });

  it.each([null, [], 'x', { version: 2, layout: { lg: [] }, widgets: [] }])(
    'rejects %j',
    (input) => {
      expect(validateDashboard(input).ok).toBe(false);
    },
  );

  it('rejects non-integer grid positions', () => {
    const input = dashboard({ layout: { lg: [{ i: 'w1', x: 0.5, y: 0, w: 6, h: 4 }] } });
    expect(validateDashboard(input).ok).toBe(false);
  });

  it('rejects duplicate widget ids and duplicate layout items', () => {
    const base = dashboard();
    const input = dashboard({
      widgets: [base.widgets[0]!, base.widgets[0]!],
      layout: {
        lg: [...base.layout.lg, ...base.layout.lg],
        md: [...base.layout.lg, ...base.layout.lg],
      },
    });
    expect(validateDashboard(input)).toEqual({
      ok: false,
      errors: [
        { path: 'widgets[1]', message: 'Duplicate widget id "w1".' },
        { path: 'layout.lg[1]', message: 'Duplicate layout item "w1".' },
        { path: 'layout.md[1]', message: 'Duplicate layout item "w1".' },
      ],
      warnings: [],
    });
  });
});

describe('validateDashboard: warnings', () => {
  function warnings(input: Dashboard) {
    const result = validateDashboard(input, { widgetTypes, dataSources });
    expect(result.ok).toBe(true);
    return result.warnings.map((w) => `${w.path}: ${w.message}`);
  }

  it('warns about widgets without a layout item and orphaned layout items', () => {
    expect(
      warnings(dashboard({ layout: { lg: [{ i: 'gone', x: 0, y: 0, w: 1, h: 1 }] } })),
    ).toEqual([
      'widgets[0]: Widget "w1" has no lg layout item. It will be placed in the first free spot.',
      'layout.lg[0]: Layout item "gone" doesn\'t match any widget and is ignored.',
    ]);
  });

  it('warns about an unknown widget type and skips its slot checks', () => {
    const base = dashboard();
    const input = dashboard({ widgets: [{ ...base.widgets[0]!, type: 'gauge', queries: [] }] });
    expect(warnings(input)).toEqual([
      'widgets[0].type: Unknown widget type "gauge". It renders as a placeholder and is kept as is when saved.',
    ]);
  });

  it('warns about unknown data sources, unknown slots and shape mismatches', () => {
    const base = dashboard();
    const input = dashboard({
      widgets: [
        {
          ...base.widgets[0]!,
          queries: [
            { slot: 'primary', dataSourceId: 'missing' },
            { slot: 'extra', dataSourceId: 'orders' },
            { slot: 'compare', dataSourceId: 'revenue' },
          ],
        },
      ],
    });
    expect(warnings(input)).toEqual([
      'widgets[0].queries[0].dataSourceId: Unknown data source "missing". The query can\'t run until it\'s registered.',
      'widgets[0].queries[1].slot: Widget type "line" has no input slot "extra".',
      'widgets[0].queries[2]: Data source "revenue" returns scalar, but slot "compare" accepts series.',
    ]);
  });

  it('warns about missing required slots and too many queries', () => {
    const base = dashboard();
    const compare = { slot: 'compare', dataSourceId: 'orders' };
    const input = dashboard({
      widgets: [{ ...base.widgets[0]!, queries: [compare, compare, compare] }],
    });
    expect(warnings(input)).toEqual([
      'widgets[0].queries: Slot "primary" needs a data source.',
      'widgets[0].queries: Slot "compare" takes at most 2 queries, found 3.',
    ]);
  });

  it('says "query" for a slot that takes one', () => {
    const base = dashboard();
    const primary = { slot: 'primary', dataSourceId: 'orders' };
    const input = dashboard({ widgets: [{ ...base.widgets[0]!, queries: [primary, primary] }] });
    expect(warnings(input)).toEqual([
      'widgets[0].queries: Slot "primary" takes at most 1 query, found 2.',
    ]);
  });

  it('checks options against the widget type schema', () => {
    const base = dashboard();
    const input = dashboard({ widgets: [{ ...base.widgets[0]!, options: { smooth: 'yes' } }] });
    expect(warnings(input)).toEqual([
      'widgets[0].options.smooth: Invalid input: expected boolean, received string',
    ]);
  });

  it('reports an options problem on the whole object at the options path', () => {
    const strict: WidgetTypeDefinition<null> = {
      ...line,
      type: 'strict',
      optionsSchema: z.object({}).refine(() => false, 'Options are never valid'),
    };
    const result = validateDashboard(
      dashboard({ widgets: [{ ...dashboard().widgets[0]!, type: 'strict' }] }),
      { widgetTypes: createWidgetTypeRegistry([strict]) },
    );
    expect(result.warnings).toEqual([
      { path: 'widgets[0].options', message: 'Options are never valid' },
    ]);
  });

  it('skips registry checks when no registries are given', () => {
    const base = dashboard();
    const input = dashboard({ widgets: [{ ...base.widgets[0]!, type: 'gauge', queries: [] }] });
    expect(validateDashboard(input)).toMatchObject({ ok: true, warnings: [] });
  });
});
