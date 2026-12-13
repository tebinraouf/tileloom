import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import {
  bind,
  bindVariable,
  contextPaths,
  resolveParams,
  type JsonValue,
  type Params,
} from './bindings';
import {
  BREAKPOINTS,
  isVariableValue,
  validateDashboard,
  variableDefaults,
  type Dashboard,
  type DashboardVariable,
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
import { bindableVariables, describeFields, type FormField } from './form-fields';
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
      version: fc.constant(2 as const),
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

// Calendar dates from year 1 to 9999, as YYYY-MM-DD.
const day = fc
  .integer({ min: -719162, max: 2932896 })
  .map((days) => new Date(days * 86_400_000).toISOString().slice(0, 10));
const variableName = fc.stringMatching(/^[A-Za-z][A-Za-z0-9_]{0,8}$/);
const variable = (name: string): fc.Arbitrary<DashboardVariable> => {
  const optional = { requiredKeys: ['name', 'type'] as ('name' | 'type')[], noNullPrototype: true };
  const base = { name: fc.constant(name), label: fc.string() };
  return fc.oneof(
    fc.record({ ...base, type: fc.constant('text' as const), default: fc.string() }, optional),
    fc.record(
      {
        ...base,
        type: fc.constant('number' as const),
        default: fc.double({ noNaN: true, noDefaultInfinity: true }).map((n) => n + 0),
      },
      optional,
    ),
    fc
      .uniqueArray(fc.string({ minLength: 1, maxLength: 6 }), { minLength: 1, maxLength: 5 })
      .chain((values) =>
        fc.record(
          {
            ...base,
            type: fc.constant('select' as const),
            options: fc.constant(values.map((value) => ({ value }))),
            default: fc.constantFrom(...values),
          },
          { requiredKeys: ['name', 'type', 'options'], noNullPrototype: true },
        ),
      ),
    fc.record(
      {
        ...base,
        type: fc.constant('dateRange' as const),
        default: fc
          .tuple(day, day)
          .map(([a, b]) => (a <= b ? { from: a, to: b } : { from: b, to: a })),
      },
      optional,
    ),
  );
};
const variables: fc.Arbitrary<DashboardVariable[]> = fc
  .uniqueArray(variableName, { maxLength: 6 })
  .chain((names) => fc.tuple(...names.map(variable)));
const variableBinding = fc.oneof(
  path.map((key) => bindVariable(key)),
  fc.tuple(path, literal).map(([key, fallback]) => bindVariable(key, fallback)),
);
const HOSTILE = [
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'hasOwnProperty',
  '__proto__.polluted',
  'constructor.prototype',
  'constructor.prototype.polluted',
  'period.__proto__',
  'period.constructor.name',
  'toString.name',
];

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
        const result = loadDashboard({ ...extra, version: 2, widgets: 'nope' });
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
          version: 2,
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

describe('dashboard variables', () => {
  const empty = { version: 2, layout: { lg: [] }, widgets: [] };

  it('loads every well-formed list, keeps it through JSON and gives typed defaults', () => {
    fc.assert(
      fc.property(variables, (list) => {
        const saved = JSON.parse(JSON.stringify({ ...empty, variables: list })) as Dashboard;
        const loaded = loadDashboard(saved);
        expect(loaded).toEqual({ ok: true, dashboard: saved, warnings: [] });

        const values = variableDefaults(saved.variables);
        const declared = new Map(list.map((entry) => [entry.name, entry]));
        for (const [name, value] of Object.entries(values)) {
          const type = declared.get(name)?.type;
          if (type === 'number') expect(typeof value).toBe('number');
          else if (type === 'dateRange') expect(Object.keys(value).sort()).toEqual(['from', 'to']);
          else expect(typeof value).toBe('string');
        }
        expect(Object.keys(values).every((name) => declared.has(name))).toBe(true);
        for (const entry of list) {
          const expected = entry.default ?? (entry.type === 'text' ? '' : undefined);
          expect(Object.hasOwn(values, entry.name)).toBe(expected !== undefined);
          expect(values[entry.name]).toEqual(expected);
        }
      }),
    );
  });

  it('isVariableValue never throws and accepts exactly what a default may be', () => {
    fc.assert(
      fc.property(variables, fc.anything(), (list, value) => {
        for (const entry of list) {
          const accepted = isVariableValue(entry, value);
          // A default of `undefined` means "no default", which is always allowed.
          if (value !== undefined) {
            const result = validateDashboard({
              ...empty,
              variables: [{ ...entry, default: value }],
            });
            expect(result.ok).toBe(accepted);
          }
          if (entry.default !== undefined) expect(isVariableValue(entry, entry.default)).toBe(true);
        }
      }),
    );
  });

  it('never throws, whatever "variables" holds', () => {
    const loose = fc.array(
      fc.record(
        {
          name: fc.oneof(variableName, fc.anything()),
          type: fc.oneof(fc.constantFrom('text', 'number', 'select', 'dateRange'), fc.anything()),
          label: fc.anything(),
          default: fc.anything(),
          options: fc.oneof(
            fc.anything(),
            fc.array(fc.record({ value: fc.anything() }, { requiredKeys: [] })),
          ),
        },
        { requiredKeys: [] },
      ),
      { maxLength: 4 },
    );
    fc.assert(
      fc.property(fc.oneof(fc.anything(), loose), (input) => {
        for (const check of [validateDashboard, loadDashboard]) {
          const result = check({ ...empty, variables: input });
          expect(result.ok ? result.warnings : result.errors).toBeInstanceOf(Array);
          if (result.ok) expect(() => variableDefaults(result.dashboard.variables)).not.toThrow();
        }
      }),
    );
  });

  it('loads any version 1 dashboard as the same document at version 2', () => {
    fc.assert(
      fc.property(dashboard, (input) => {
        const saved = JSON.parse(JSON.stringify({ ...input, version: 1 })) as Dashboard;
        const before = structuredClone(saved);
        const loaded = loadDashboard(saved);
        expect(loaded.ok && loaded.dashboard).toEqual({ ...before, version: 2 });
        expect(saved).toEqual(before);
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

  // A row of lg tiles from edge to edge, each wide enough to stay at least MIN_DERIVED_WIDTH
  // columns on a grid of `count` columns (narrower ones are widened, and then can't all fit).
  const fullRow = (count: number): fc.Arbitrary<LayoutItem[]> => {
    const least = Math.ceil((MIN_DERIVED_WIDTH * GRID_COLUMNS.lg) / count);
    return fc
      .array(
        fc.record({
          w: fc.integer({ min: least, max: GRID_COLUMNS.lg }),
          h: fc.integer({ min: 1, max: 6 }),
        }),
        { minLength: 1, maxLength: 6 },
      )
      .map((tiles) => {
        const row: LayoutItem[] = [];
        let x = 0;
        for (const [index, tile] of tiles.entries()) {
          // The last tile, or one that would leave too little room for another, takes the rest.
          const last = index === tiles.length - 1 || x + tile.w > GRID_COLUMNS.lg - least;
          const w = last ? GRID_COLUMNS.lg - x : tile.w;
          row.push({ i: `t${index}`, x, y: 0, w, h: tile.h });
          x += w;
          if (last) break;
        }
        return row;
      });
  };

  it('deriveLayout fills the whole row on grids of 6 or more columns when lg does', () => {
    fc.assert(
      fc.property(
        fc
          .integer({ min: 6, max: GRID_COLUMNS.lg })
          .chain((count) => fc.tuple(fc.constant(count), fullRow(count))),
        ([count, row]) => {
          const derived = deriveLayout(row, count);
          expect(derived.every((entry) => entry.y === 0)).toBe(true);
          let edge = 0;
          for (const entry of [...derived].sort((a, b) => a.x - b.x)) {
            expect(entry.x).toBe(edge);
            edge = entry.x + entry.w;
          }
          expect(edge).toBe(count);
        },
      ),
    );
  });

  it('deriveLayout still rounds widths down on grids under 6 columns', () => {
    fc.assert(
      fc.property(items(GRID_COLUMNS.lg), fc.integer({ min: 1, max: 5 }), (lg, count) => {
        const widths = new Map(deriveLayout(lg, count).map((entry) => [entry.i, entry.w]));
        for (const entry of lg) {
          const scaled = Math.floor((entry.w * count) / GRID_COLUMNS.lg);
          expect(widths.get(entry.i)).toBe(
            Math.min(count, Math.max(Math.min(MIN_DERIVED_WIDTH, count), scaled)),
          );
        }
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

describe('variable bindings', () => {
  const mixed: fc.Arbitrary<Params> = fc.dictionary(
    id,
    fc.oneof(literal, binding, variableBinding),
    { maxKeys: 6 },
  );
  const values = fc.dictionary(path, literal);

  it('passes literal params through, whatever the variables are', () => {
    fc.assert(
      fc.property(
        fc.dictionary(id, literal),
        fc.dictionary(id, fc.anything()),
        fc.dictionary(id, fc.anything()),
        (params, context, vars) => {
          expect(resolveParams(params, context, vars)).toEqual({ ok: true, params });
        },
      ),
    );
  });

  it('gives each bound param its value, its default, or a place in the missing list', () => {
    fc.assert(
      fc.property(fc.dictionary(id, variableBinding, { maxKeys: 6 }), values, (params, vars) => {
        const result = resolveParams(params, {}, vars);
        const waiting = Object.values(params).flatMap((value) => {
          const { $var, default: fallback } = value as { $var: string; default?: JsonValue };
          const only = resolveParams({ p: value }, {}, vars);
          if (only.ok) {
            // A value wins over the default; the default is used only when there is no value.
            const direct = resolveParams({ p: bindVariable($var) }, {}, vars);
            expect(only.params.p).toEqual(direct.ok ? direct.params.p : fallback);
            return [];
          }
          expect(fallback).toBeUndefined();
          expect(only).toEqual({ ok: false, missing: [], missingVariables: [$var.split('.')[0]] });
          return only.missingVariables;
        });
        if (result.ok) {
          expect(waiting).toEqual([]);
          expect(Object.keys(result.params).sort()).toEqual(Object.keys(params).sort());
        } else {
          expect(result.missing).toEqual([]);
          expect(result.missingVariables).toEqual([...new Set(waiting)]);
        }
      }),
    );
  });

  it('keeps context and variables apart', () => {
    const pick = (params: Params, want: '$ctx' | '$var'): Params =>
      Object.fromEntries(
        Object.entries(params).filter(
          ([, value]) => typeof value === 'object' && value !== null && want in value,
        ),
      );
    fc.assert(
      fc.property(mixed, values, values, values, values, (params, context, vars, more, other) => {
        const base = resolveParams(params, context, vars);
        // More context never changes a $var param, and more variables never change a $ctx param.
        const moreContext = resolveParams(pick(params, '$var'), { ...context, ...more }, vars);
        expect(moreContext).toEqual(resolveParams(pick(params, '$var'), {}, vars));
        const moreVariables = resolveParams(pick(params, '$ctx'), context, { ...vars, ...other });
        expect(moreVariables).toEqual(resolveParams(pick(params, '$ctx'), context));
        if (!base.ok) {
          expect(base.missing).toEqual(moreVariables.ok ? [] : moreVariables.missing);
          expect(base.missingVariables).toEqual(moreContext.ok ? [] : moreContext.missingVariables);
        }
      }),
    );
  });

  it('never reads inherited properties or changes Object.prototype for hostile names', () => {
    const name = fc.constantFrom(...HOSTILE);
    fc.assert(
      fc.property(
        fc.array(name, { minLength: 1, maxLength: 4 }),
        fc.dictionary(fc.oneof(name, path), literal, { maxKeys: 4, noNullPrototype: true }),
        (names, vars) => {
          const before = Object.getOwnPropertyNames(Object.prototype);
          const params = Object.fromEntries(
            names.map((entry, i) => [`p${i}`, bindVariable(entry)]),
          );
          for (const entry of names) {
            const result = resolveParams({ p: bindVariable(entry) }, {}, vars);
            // Only an own key with that exact name has a value. The values here are literals,
            // which have no own properties, so a dotted path can't reach into one.
            if (Object.hasOwn(vars, entry)) {
              expect(result).toEqual({ ok: true, params: { p: vars[entry] } });
            } else {
              expect(result).toMatchObject({ ok: false, missing: [] });
            }
          }
          expect(resolveParams(params, {}, {}).ok).toBe(false);
          expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(before);
          expect(({} as { polluted?: unknown }).polluted).toBeUndefined();

          const loaded = loadDashboard({
            version: 2,
            variables: [{ name: 'period', type: 'dateRange' }],
            layout: { lg: [{ i: 'a', x: 0, y: 0, w: 1, h: 1 }] },
            widgets: [{ id: 'a', type: 't', queries: [{ slot: 's', dataSourceId: 'd', params }] }],
          });
          expect(loaded.ok && loaded.warnings).toHaveLength(names.length);
          expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(before);
        },
      ),
    );
  });

  it('a declared variable named like an Object.prototype member resolves to its own default', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('constructor', 'toString', 'valueOf', 'hasOwnProperty'),
        (name) => {
          const defaults = variableDefaults([{ name, type: 'text', default: 'mine' }]);
          expect(resolveParams({ p: bindVariable(name) }, {}, defaults)).toEqual({
            ok: true,
            params: { p: 'mine' },
          });
          expect(resolveParams({ p: bindVariable(name) }, {}, variableDefaults([]))).toEqual({
            ok: false,
            missing: [],
            missingVariables: [name],
          });
        },
      ),
    );
  });
});

describe('variables a param can be bound to', () => {
  const base = { key: 'p', label: 'p', required: true };
  const field: fc.Arbitrary<FormField> = fc.oneof(
    fc.constant({ ...base, kind: 'text' as const }),
    fc.constant({ ...base, kind: 'number' as const, integer: false }),
    fc.constant({ ...base, kind: 'boolean' as const }),
    fc
      .array(fc.oneof(fc.string({ maxLength: 6 }), fc.integer(), fc.boolean()), { maxLength: 8 })
      .map((choices) => ({ ...base, kind: 'select' as const, choices })),
  );

  it('offers only refs that a dashboard with those variables accepts', () => {
    fc.assert(
      fc.property(field, variables, (param, declared) => {
        const offered = bindableVariables(param, declared);
        const bound: Dashboard = {
          version: 2,
          variables: declared,
          layout: {
            lg: offered.map((_, index) => ({ i: `w${index}`, x: 0, y: index, w: 1, h: 1 })),
          },
          widgets: offered.map(({ ref }, index) => ({
            id: `w${index}`,
            type: 'kpi',
            queries: [{ slot: 'value', dataSourceId: 'source', params: { p: bindVariable(ref) } }],
          })),
        };
        // No "Unknown variable" and no "has no part" warning: every ref names something real.
        expect(validateDashboard(bound)).toMatchObject({ ok: true, warnings: [] });
        for (const { ref, variable, part } of offered) {
          expect(declared).toContain(variable);
          expect(ref).toBe(part ? `${variable.name}.${part}` : variable.name);
          expect(part !== undefined).toBe(variable.type === 'dateRange');
        }
      }),
    );
  });

  it('never offers a variable whose value the param would reject', () => {
    fc.assert(
      fc.property(field, variables, (param, declared) => {
        for (const { variable } of bindableVariables(param, declared)) {
          if (param.kind === 'boolean') throw new Error('A checkbox takes no variable.');
          if (param.kind === 'number') expect(variable.type).toBe('number');
          if (param.kind === 'text') expect(variable.type).not.toBe('number');
          if (param.kind === 'select') {
            expect(variable.type).toBe('select');
            const { options } = variable as Extract<DashboardVariable, { type: 'select' }>;
            for (const option of options) expect(param.choices).toContain(option.value);
          }
        }
      }),
    );
  });
});

describe('describeFields with arbitrary metadata', () => {
  // Metadata is whatever the host's schema says, so `format` can be anything at all.
  const meta = fc.record(
    { format: fc.anything(), title: fc.anything(), description: fc.anything() },
    { requiredKeys: [] },
  );
  const schemas = [
    () => z.string(),
    () => z.email(),
    () => z.string().regex(/a/),
    () => z.number(),
    () => z.boolean(),
    () => z.enum(['a', 'b']),
    () => z.array(z.string()),
  ];
  const own = [undefined, 'email', undefined, undefined, undefined, undefined, undefined];

  it('gives a string format or none, and the metadata first when it is a string', () => {
    fc.assert(
      fc.property(meta, fc.nat(schemas.length - 1), fc.boolean(), (data, which, wrapped) => {
        const inner = schemas[which]!().meta(data as Record<string, unknown>);
        const { fields, unsupported } = describeFields(
          z.object({ field: wrapped ? inner.optional() : inner }),
        );
        if (which === 6) {
          expect(unsupported).toEqual(['field']);
          return;
        }
        const [field] = fields;
        const expected = typeof data.format === 'string' ? data.format : own[which];
        expect(field!.format).toBe(expected);
        expect(Object.hasOwn(field!, 'format')).toBe(expected !== undefined);
        expect(typeof field!.label).toBe('string');
      }),
    );
  });
});
