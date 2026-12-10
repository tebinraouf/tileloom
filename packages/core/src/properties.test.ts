import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bind, contextPaths, resolveParams, type JsonValue, type Params } from './bindings';
import {
  BREAKPOINTS,
  validateDashboard,
  type Dashboard,
  type LayoutItem,
  type WidgetInstance,
} from './dashboard';
import {
  addWidget,
  removeWidget,
  replaceWidget,
  updateDashboardSettings,
  updateLayout,
} from './edit';
import {
  addToLayout,
  deriveLayout,
  findFreeSpot,
  GRID_COLUMNS,
  MIN_DERIVED_WIDTH,
  removeFromLayout,
} from './layout';
import { loadDashboard, migrateDashboard } from './migrations';

// Property-based tests: fast-check generates the inputs, so these cover shapes nobody thought
// to write by hand, such as hand-edited or corrupted dashboard JSON.

// Loading drops `__proto__` keys (see the test below), so the round-trip generators leave them out.
const id = fc.string({ minLength: 1, maxLength: 8 }).filter((key) => key !== '__proto__');
const json = fc
  .jsonValue({ maxDepth: 2 })
  .filter((value) => !JSON.stringify(value).includes('__proto__')) as fc.Arbitrary<JsonValue>;
// Literal params that can't be mistaken for a binding. JSON has no NaN or Infinity.
const literal = fc.oneof(
  fc.string(),
  fc.double({ noNaN: true, noDefaultInfinity: true }),
  fc.boolean(),
  fc.constant(null),
);
const path = fc.stringMatching(/^[a-z]{1,6}(\.[a-z]{1,6}){0,2}$/);
const binding = fc.oneof(
  path.map((key) => bind(key)),
  fc.tuple(path, literal).map(([key, fallback]) => bind(key, fallback)),
);
const params: fc.Arbitrary<Params> = fc.dictionary(id, fc.oneof(literal, binding), { maxKeys: 5 });

const item = (cols: number): fc.Arbitrary<Omit<LayoutItem, 'i'>> =>
  fc
    .record({
      w: fc.integer({ min: 1, max: cols }),
      h: fc.integer({ min: 1, max: 6 }),
      y: fc.nat(30),
    })
    .chain((size) => fc.nat(cols - size.w).map((x) => ({ x, y: size.y, w: size.w, h: size.h })));

const items = (cols: number): fc.Arbitrary<LayoutItem[]> =>
  fc
    .uniqueArray(id, { maxLength: 12 })
    .chain((ids) => fc.tuple(...ids.map((i) => item(cols).map((place) => ({ i, ...place })))));

const widget = (widgetId: string): fc.Arbitrary<WidgetInstance> =>
  fc.record(
    {
      id: fc.constant(widgetId),
      type: id,
      title: fc.string(),
      queries: fc.array(
        fc.record(
          { slot: id, dataSourceId: id, params },
          { requiredKeys: ['slot', 'dataSourceId'] },
        ),
        { maxLength: 3 },
      ),
      options: fc.dictionary(id, json, { maxKeys: 4 }),
      refreshInterval: fc.integer({ min: 5, max: 3600 }),
    },
    { requiredKeys: ['id', 'type', 'queries'], noNullPrototype: true },
  );

const dashboard: fc.Arbitrary<Dashboard> = items(GRID_COLUMNS.lg).chain((lg) =>
  fc.record(
    {
      version: fc.constant(1 as const),
      title: fc.string(),
      refreshInterval: fc.integer({ min: 5, max: 3600 }),
      layout: fc.record(
        { lg: fc.constant(lg), sm: fc.constant(deriveLayout(lg, GRID_COLUMNS.sm)) },
        { requiredKeys: ['lg'], noNullPrototype: true },
      ),
      widgets: fc.tuple(...lg.map((entry) => widget(entry.i))),
    },
    { requiredKeys: ['version', 'layout', 'widgets'], noNullPrototype: true },
  ),
);

function overlapping(layout: readonly Omit<LayoutItem, 'i'>[]): boolean {
  return layout.some((a, index) =>
    layout
      .slice(index + 1)
      .some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h),
  );
}

describe('loading untrusted dashboard JSON', () => {
  it('never throws, whatever it is given', () => {
    fc.assert(
      fc.property(fc.anything(), (input) => {
        const result = validateDashboard(input);
        expect(result.ok ? result.warnings : result.errors).toBeInstanceOf(Array);
        expect(typeof loadDashboard(input).ok).toBe('boolean');
      }),
    );
  });

  it('reports a problem for anything that claims a version but has the wrong shape', () => {
    fc.assert(
      fc.property(fc.dictionary(fc.string(), fc.anything()), (extra) => {
        const result = loadDashboard({ ...extra, version: 1, widgets: 'nope' });
        expect(result.ok).toBe(false);
      }),
    );
  });

  it('accepts every well-formed dashboard and keeps it intact through JSON', () => {
    fc.assert(
      fc.property(dashboard, (input) => {
        const before = structuredClone(input);
        const loaded = loadDashboard(JSON.parse(JSON.stringify(input)));
        expect(loaded.ok).toBe(true);
        if (loaded.ok) expect(loaded.dashboard).toEqual(JSON.parse(JSON.stringify(input)));
        expect(input).toEqual(before);
      }),
    );
  });

  it('keeps fields it does not know, on the dashboard and on widgets', () => {
    fc.assert(
      fc.property(dashboard, json, (input, extra) => {
        const custom = {
          ...input,
          appMeta: extra,
          widgets: input.widgets.map((entry) => ({ ...entry, appMeta: extra })),
        };
        const loaded = loadDashboard(JSON.parse(JSON.stringify(custom)));
        expect(loaded.ok && loaded.dashboard).toEqual(JSON.parse(JSON.stringify(custom)));
      }),
    );
  });

  it('drops __proto__ keys from options and params without touching Object.prototype', () => {
    fc.assert(
      fc.property(fc.jsonValue({ maxDepth: 1 }), (payload) => {
        const hostile = JSON.parse(
          `{"__proto__":${JSON.stringify(payload)},"nested":{"__proto__":{"polluted":true}}}`,
        ) as Record<string, JsonValue>;
        const loaded = loadDashboard({
          version: 1,
          layout: { lg: [] },
          widgets: [
            {
              id: 'a',
              type: 't',
              queries: [{ slot: 's', dataSourceId: 'd', params: hostile }],
              options: hostile,
            },
          ],
        });
        expect(loaded.ok).toBe(true);
        if (!loaded.ok) return;
        const [first] = loaded.dashboard.widgets;
        expect(first?.options).toEqual({ nested: {} });
        expect(first?.queries[0]?.params).toEqual({ nested: {} });
        expect(Object.hasOwn(first?.options ?? {}, '__proto__')).toBe(false);
        expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
      }),
    );
  });

  it('migrating a current dashboard returns an equal copy, not the same object', () => {
    fc.assert(
      fc.property(dashboard, (input) => {
        const migrated = migrateDashboard(input);
        expect(migrated).toEqual(input);
        expect(migrated).not.toBe(input);
      }),
    );
  });
});

describe('layout placement', () => {
  const cols = fc.constantFrom(...BREAKPOINTS.map((breakpoint) => GRID_COLUMNS[breakpoint]));

  it('findFreeSpot stays on the grid and never lands on another tile', () => {
    fc.assert(
      fc.property(
        cols.chain((count) => fc.tuple(fc.constant(count), items(count))),
        fc.record({ w: fc.integer({ min: 1, max: 20 }), h: fc.integer({ min: 1, max: 8 }) }),
        fc.nat(20),
        ([count, existing], size, fromRow) => {
          const spot = findFreeSpot(existing, size, count, fromRow);
          expect(spot.x).toBeGreaterThanOrEqual(0);
          expect(spot.x + spot.w).toBeLessThanOrEqual(count);
          expect(spot.y).toBeGreaterThanOrEqual(fromRow);
          expect(spot.w).toBe(Math.min(size.w, count));
          expect(existing.some((other) => overlapping([spot, other]))).toBe(false);
        },
      ),
    );
  });

  it('deriveLayout keeps every tile, on the grid, wide enough and without overlaps', () => {
    fc.assert(
      fc.property(items(GRID_COLUMNS.lg), cols, (lg, count) => {
        const derived = deriveLayout(lg, count);
        expect(derived.map((entry) => entry.i).sort()).toEqual(lg.map((entry) => entry.i).sort());
        for (const entry of derived) {
          expect(entry.x).toBeGreaterThanOrEqual(0);
          expect(entry.x + entry.w).toBeLessThanOrEqual(count);
          expect(entry.w).toBeGreaterThanOrEqual(Math.min(MIN_DERIVED_WIDTH, count));
        }
        expect(overlapping(derived)).toBe(false);
      }),
    );
  });

  it('adding a tile and removing it again leaves every stored layout as it was', () => {
    fc.assert(
      fc.property(items(GRID_COLUMNS.lg), items(GRID_COLUMNS.sm), (lg, sm) => {
        const layout = { lg, sm };
        const added = addToLayout(layout, '\u0000new');
        expect(added.lg).toHaveLength(lg.length + 1);
        expect(added.md).toBeUndefined();
        expect(removeFromLayout(added, '\u0000new')).toEqual(layout);
      }),
    );
  });
});

describe('editing a dashboard', () => {
  it('stays valid through add, replace, move and remove', () => {
    fc.assert(
      fc.property(dashboard, widget('ignored'), (input, extra) => {
        const { id: _unused, ...fresh } = extra;
        const added = addWidget(input, fresh);
        const newId = added.widgets.at(-1)!.id;
        expect(input.widgets.some((entry) => entry.id === newId)).toBe(false);
        expect(validateDashboard(added).ok).toBe(true);

        const replaced = replaceWidget(added, newId, { type: 'other', queries: [] });
        expect(replaced.layout).toBe(added.layout);
        expect(validateDashboard(replaced).ok).toBe(true);

        const moved = updateLayout(replaced, 'lg', replaced.layout.lg);
        expect(validateDashboard(moved).ok).toBe(true);

        const removed = removeWidget(moved, newId);
        expect(removed.widgets).toEqual(input.widgets);
        expect(removed.layout).toEqual(input.layout);
      }),
    );
  });
});

describe('dashboard settings', () => {
  it('changes only the title and refresh interval, and the result still validates', () => {
    fc.assert(
      fc.property(
        dashboard,
        json,
        fc.record(
          {
            title: fc.option(fc.string(), { nil: undefined }),
            refreshInterval: fc.option(fc.integer({ min: 5 }), { nil: undefined }),
          },
          { requiredKeys: [] },
        ),
        (input, extra, settings) => {
          const custom = { ...input, appMeta: extra };
          const before = structuredClone(custom);
          const next = updateDashboardSettings(custom, settings);
          expect(custom).toEqual(before);
          expect(validateDashboard(next).ok).toBe(true);

          const { title, refreshInterval, ...rest } = next;
          const { title: oldTitle, refreshInterval: oldInterval, ...oldRest } = custom;
          expect(rest).toEqual(oldRest);
          const hasTitle = Object.hasOwn(settings, 'title');
          expect(title).toBe(hasTitle ? settings.title?.trim() || undefined : oldTitle);
          expect(refreshInterval).toBe(
            Object.hasOwn(settings, 'refreshInterval') ? settings.refreshInterval : oldInterval,
          );
          // A removed setting leaves no key behind, so it's gone from the JSON as well.
          expect(Object.hasOwn(next, 'title')).toBe(title !== undefined);
          expect(Object.hasOwn(next, 'refreshInterval')).toBe(refreshInterval !== undefined);
        },
      ),
    );
  });

  it('removes the title when it is only whitespace', () => {
    fc.assert(
      fc.property(
        dashboard,
        fc.string({ unit: fc.constantFrom(' ', '\t', '\n', '\u00a0') }),
        (input, blank) => {
          expect(Object.hasOwn(updateDashboardSettings(input, { title: blank }), 'title')).toBe(
            false,
          );
        },
      ),
    );
  });
});

describe('context bindings', () => {
  it('passes literal params through untouched', () => {
    fc.assert(
      fc.property(
        fc.dictionary(id, literal),
        fc.dictionary(id, fc.anything()),
        (values, context) => {
          expect(resolveParams(values, context)).toEqual({ ok: true, params: values });
          expect(contextPaths(values)).toEqual([]);
        },
      ),
    );
  });

  it('resolves, falls back or reports missing, and nothing else', () => {
    fc.assert(
      fc.property(params, fc.dictionary(path, literal), (values, context) => {
        const result = resolveParams(values, context);
        const paths = contextPaths(values);
        if (result.ok) {
          expect(Object.keys(result.params).sort()).toEqual(Object.keys(values).sort());
        } else {
          expect(result.missing.length).toBeGreaterThan(0);
          expect(new Set(result.missing).size).toBe(result.missing.length);
          for (const missing of result.missing) expect(paths).toContain(missing);
        }
      }),
    );
  });

  it('reads the value a binding points at, by key or by dot path', () => {
    fc.assert(
      fc.property(
        path,
        literal.filter((value) => value !== null),
        (key, value) => {
          const nested = key
            .split('.')
            .reduceRight<unknown>((inner, part) => ({ [part]: inner }), value);
          const expected = { ok: true, params: { p: value } };
          expect(resolveParams({ p: bind(key) }, { [key]: value })).toEqual(expected);
          expect(resolveParams({ p: bind(key) }, nested as Record<string, unknown>)).toEqual(
            expected,
          );
        },
      ),
    );
  });
});
