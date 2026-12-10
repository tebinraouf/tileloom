import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  isVariableValue,
  resolveParams,
  validateDashboard,
  variableDefaults,
  type DashboardVariable,
} from '@tileloom/core';
import { sameValue, seedValues, valueOf, variableValues } from './variable-values';

const declared: DashboardVariable[] = [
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

describe('variableValues', () => {
  it('gives the defaults when nothing is set', () => {
    expect(variableValues(declared)).toEqual(variableDefaults(declared));
    expect(variableValues()).toEqual({});
  });

  it('lets a set value win over the default, one variable at a time', () => {
    expect(variableValues(declared, { region: 'south', floor: 0 })).toEqual({
      search: '',
      limit: 10,
      floor: 0,
      region: 'south',
      period: { from: '2026-11-01', to: '2026-11-30' },
    });
  });

  it('lists the variables in declaration order, whatever order they were set in', () => {
    const values = variableValues(declared, {
      period: { from: '2026-01-01', to: '2026-01-02' },
      search: 'a',
    });
    expect(Object.keys(values)).toEqual(['search', 'limit', 'region', 'period']);
  });

  it('ignores a value that does not fit its variable and uses the default', () => {
    const values = variableValues(declared, {
      search: 5,
      limit: '5',
      floor: Infinity,
      region: 'west',
      period: { from: '2026-12-31', to: '2026-12-01' },
    });
    expect(values).toEqual(variableDefaults(declared));
  });

  it('ignores names the dashboard does not declare', () => {
    expect(variableValues(declared, { plan: 'team', __proto__: 'x', toString: 'y' })).toEqual(
      variableDefaults(declared),
    );
  });

  it('reads set values by own key, so a variable named like a prototype member gets its default', () => {
    const odd: DashboardVariable[] = [
      { name: 'constructor', type: 'text', default: 'mine' },
      { name: 'toString', type: 'text' },
      { name: 'valueOf', type: 'number' },
    ];
    const values = variableValues(odd, {});
    expect(values).toEqual({ constructor: 'mine', toString: '' });
    expect(Object.hasOwn(values, 'valueOf')).toBe(false);
    expect(valueOf(values, 'valueOf')).toBeUndefined();
    expect(valueOf(values, 'constructor')).toBe('mine');
  });

  it('copies a date range, dropping extra keys and sharing nothing with its source', () => {
    const given = { from: '2026-01-01', to: '2026-01-31', extra: { deep: true } };
    const fromSet = variableValues(declared, { period: given }).period;
    expect(fromSet).toEqual({ from: '2026-01-01', to: '2026-01-31' });
    expect(fromSet).not.toBe(given);
    expect(variableValues(declared).period).not.toBe(declared[4]!.default);
  });
});

describe('seedValues', () => {
  it('copies the own keys of an object', () => {
    const initial = { region: 'south' };
    expect(seedValues(initial)).toEqual(initial);
    expect(seedValues(initial)).not.toBe(initial);
  });

  it('treats anything that is not an object as nothing', () => {
    for (const initial of [undefined, null, 'region=south', 7, true]) {
      expect(seedValues(initial)).toEqual({});
    }
  });

  it('keeps a "__proto__" key as plain data', () => {
    const seed = seedValues(JSON.parse('{"__proto__": {"polluted": true}}'));
    expect(Object.hasOwn(seed, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(seed)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('sameValue', () => {
  it('compares date ranges by their ends and everything else by identity', () => {
    expect(sameValue({ from: 'a', to: 'b' }, { from: 'a', to: 'b' })).toBe(true);
    expect(sameValue({ from: 'a', to: 'b' }, { from: 'a', to: 'c' })).toBe(false);
    expect(sameValue('a', 'a')).toBe(true);
    expect(sameValue(1, '1' as never)).toBe(false);
    expect(sameValue(undefined, undefined)).toBe(true);
    expect(sameValue('', undefined)).toBe(false);
    expect(sameValue({ from: 'a', to: 'b' }, undefined)).toBe(false);
  });
});

// Property-based, in the style of core's properties.test.ts: `initialVariables` usually comes
// from a URL, so it is untrusted.
describe('initialVariables as untrusted input', () => {
  const day = fc
    .integer({ min: -719162, max: 2932896 })
    .map((days) => new Date(days * 86_400_000).toISOString().slice(0, 10));
  const range = fc.record({ from: day, to: day });
  const name = fc.oneof(
    fc.stringMatching(/^[A-Za-z][A-Za-z0-9_]{0,8}$/),
    fc.constantFrom('constructor', 'toString', 'valueOf', 'hasOwnProperty', 'prototype'),
  );
  const variable = (variableName: string): fc.Arbitrary<DashboardVariable> => {
    const optional = {
      requiredKeys: ['name', 'type'] as ('name' | 'type')[],
      noNullPrototype: true,
    };
    const base = { name: fc.constant(variableName) };
    return fc.oneof(
      fc.record({ ...base, type: fc.constant('text' as const), default: fc.string() }, optional),
      fc.record({ ...base, type: fc.constant('number' as const), default: fc.integer() }, optional),
      fc.record(
        {
          ...base,
          type: fc.constant('select' as const),
          options: fc.constant<{ value: string }[]>([{ value: 'a' }, { value: 'b' }]),
          default: fc.constantFrom<string[]>('a', 'b'),
        },
        { requiredKeys: ['name', 'type', 'options'], noNullPrototype: true },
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
  const variables = fc
    .uniqueArray(name, { maxLength: 6 })
    .chain((names) => fc.tuple(...names.map(variable)));
  // Arbitrary JSON, plus values of the right shapes under names that may or may not be declared.
  const plausible = fc.oneof(
    fc.string(),
    fc.integer(),
    fc.constantFrom('a', 'b'),
    range,
    fc.jsonValue(),
  );
  const initial = fc.oneof(
    fc.jsonValue(),
    fc.dictionary(fc.oneof(name, fc.constantFrom('__proto__', '')), plausible, { maxKeys: 8 }),
  );

  it('gives only declared variables a value, each one valid for its declaration, and never throws', () => {
    fc.assert(
      fc.property(variables, initial, (list, given) => {
        // Through JSON, as a host would read it from a URL: "__proto__" becomes an own key.
        const parsed: unknown = JSON.parse(JSON.stringify(given));
        const values = variableValues(list, seedValues(parsed));
        const byName = new Map(list.map((entry) => [entry.name, entry]));
        for (const [key, value] of Object.entries(values)) {
          expect(byName.has(key)).toBe(true);
          expect(isVariableValue(byName.get(key)!, value)).toBe(true);
        }
        // A variable is left out only when nothing valid was given and it has no default.
        for (const entry of list) {
          const fallback = entry.default ?? (entry.type === 'text' ? '' : undefined);
          if (fallback !== undefined) expect(Object.hasOwn(values, entry.name)).toBe(true);
        }
        expect(Object.getPrototypeOf(values)).toBe(Object.prototype);
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      }),
    );
  });

  it('is a fixed point: passing the values back in gives the same values', () => {
    fc.assert(
      fc.property(variables, initial, (list, given) => {
        const values = variableValues(list, seedValues(JSON.parse(JSON.stringify(given))));
        const again = variableValues(list, seedValues(JSON.parse(JSON.stringify(values))));
        expect(again).toEqual(values);
        expect(Object.keys(again)).toEqual(Object.keys(values));
      }),
    );
  });

  it('makes values that are valid defaults and resolve through $var by own key', () => {
    fc.assert(
      fc.property(variables, initial, (list, given) => {
        const values = variableValues(list, seedValues(JSON.parse(JSON.stringify(given))));
        const withDefaults = list.map((entry) =>
          Object.hasOwn(values, entry.name) ? { ...entry, default: values[entry.name] } : entry,
        );
        expect(
          validateDashboard({
            version: 2,
            variables: withDefaults,
            layout: { lg: [] },
            widgets: [],
          }).ok,
        ).toBe(true);
        for (const entry of list) {
          const resolved = resolveParams({ p: { $var: entry.name } }, {}, values);
          expect(resolved.ok).toBe(Object.hasOwn(values, entry.name));
        }
      }),
    );
  });
});
