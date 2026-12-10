import { describe, expect, it } from 'vitest';
import {
  bind,
  bindVariable,
  contextPaths,
  isContextBinding,
  isVariableBinding,
  paramsSchema,
  resolveParams,
} from './bindings';

describe('bind', () => {
  it('builds a binding, with a default only when given', () => {
    expect(bind('customerId')).toEqual({ $ctx: 'customerId' });
    expect(bind('days', 30)).toEqual({ $ctx: 'days', default: 30 });
    expect(bind('region', null)).toEqual({ $ctx: 'region', default: null });
  });
});

describe('isContextBinding', () => {
  it.each([
    [{ $ctx: 'a' }, true],
    [{ $ctx: 'a', default: [1, 2] }, true],
    [{ $ctx: '' }, false],
    [{ $ctx: 'a', other: 1 }, false],
    [{ ctx: 'a' }, false],
    ['$ctx', false],
    [null, false],
  ])('%j -> %s', (value, expected) => {
    expect(isContextBinding(value)).toBe(expected);
  });
});

describe('resolveParams', () => {
  const context = {
    customerId: 'c-42',
    customer: { id: 'c-42', region: { code: 'EU' } },
    'feature.flag': true,
    nothing: null,
    unset: undefined,
  };

  it('keeps literals and resolves bindings', () => {
    const result = resolveParams(
      { customerId: bind('customerId'), days: 7, tags: ['a'], filter: { status: 'open' } },
      context,
    );
    expect(result).toEqual({
      ok: true,
      params: { customerId: 'c-42', days: 7, tags: ['a'], filter: { status: 'open' } },
    });
  });

  it('follows dot paths', () => {
    expect(resolveParams({ region: bind('customer.region.code') }, context)).toEqual({
      ok: true,
      params: { region: 'EU' },
    });
  });

  it('prefers an exact key that contains a dot', () => {
    expect(resolveParams({ flag: bind('feature.flag') }, context)).toEqual({
      ok: true,
      params: { flag: true },
    });
  });

  it('treats null as a value and undefined as missing', () => {
    expect(resolveParams({ a: bind('nothing') }, context)).toEqual({
      ok: true,
      params: { a: null },
    });
    expect(resolveParams({ a: bind('unset') }, context)).toEqual({
      ok: false,
      missing: ['unset'],
      missingVariables: [],
    });
  });

  it('uses the default when the key is missing', () => {
    expect(resolveParams({ days: bind('days', 30) }, context)).toEqual({
      ok: true,
      params: { days: 30 },
    });
  });

  it('reports every missing path once', () => {
    expect(
      resolveParams(
        { a: bind('orderId'), b: bind('customer.missing.deep'), c: bind('orderId') },
        context,
      ),
    ).toEqual({
      ok: false,
      missing: ['orderId', 'customer.missing.deep'],
      missingVariables: [],
    });
  });

  it('does not read through the prototype chain', () => {
    expect(resolveParams({ a: bind('__proto__.polluted') }, {})).toEqual({
      ok: false,
      missing: ['__proto__.polluted'],
      missingVariables: [],
    });
    expect(resolveParams({ a: bind('constructor') }, {})).toEqual({
      ok: false,
      missing: ['constructor'],
      missingVariables: [],
    });
    expect(resolveParams({ a: bind('customerId.length') }, context)).toEqual({
      ok: false,
      missing: ['customerId.length'],
      missingVariables: [],
    });
  });
});

describe('bindVariable', () => {
  it('builds a binding, with a default only when given', () => {
    expect(bindVariable('region')).toEqual({ $var: 'region' });
    expect(bindVariable('period.from', null)).toEqual({ $var: 'period.from', default: null });
    expect(Object.hasOwn(bindVariable('region'), 'default')).toBe(false);
  });
});

describe('isVariableBinding', () => {
  it.each([
    { $var: 'region' },
    { $var: 'period.from', default: null },
    { $var: 'a', default: [1] },
  ])('accepts %j', (value) => {
    expect(isVariableBinding(value)).toBe(true);
    expect(isContextBinding(value)).toBe(false);
  });

  it.each([
    null,
    'region',
    {},
    { $var: '' },
    { $var: 3 },
    { $var: 'a', other: 1 },
    { $var: 'a', $ctx: 'a' },
    { $ctx: 'a' },
    [{ $var: 'a' }],
  ])('rejects %j', (value) => {
    expect(isVariableBinding(value)).toBe(false);
  });
});

describe('resolveParams: variables', () => {
  const variables = {
    region: 'north',
    search: '',
    cleared: null,
    unset: undefined,
    period: { from: '2026-11-01', to: '2026-11-30' },
  };

  it('reads a variable, a whole date range and one end of it', () => {
    expect(
      resolveParams(
        {
          region: bindVariable('region'),
          search: bindVariable('search'),
          period: bindVariable('period'),
          from: bindVariable('period.from'),
          to: bindVariable('period.to'),
          limit: 5,
        },
        {},
        variables,
      ),
    ).toEqual({
      ok: true,
      params: {
        region: 'north',
        search: '',
        period: { from: '2026-11-01', to: '2026-11-30' },
        from: '2026-11-01',
        to: '2026-11-30',
        limit: 5,
      },
    });
  });

  it('treats null as a value and undefined as missing', () => {
    expect(resolveParams({ a: bindVariable('cleared', 'x') }, {}, variables)).toEqual({
      ok: true,
      params: { a: null },
    });
    expect(resolveParams({ a: bindVariable('unset') }, {}, variables)).toEqual({
      ok: false,
      missing: [],
      missingVariables: ['unset'],
    });
  });

  it("uses the binding's default when the variable has no value", () => {
    expect(
      resolveParams(
        { a: bindVariable('minOrders', 0), b: bindVariable('nope', null) },
        {},
        variables,
      ),
    ).toEqual({ ok: true, params: { a: 0, b: null } });
  });

  it('reports each missing variable once, by name', () => {
    expect(
      resolveParams(
        {
          a: bindVariable('range.from'),
          b: bindVariable('range.to'),
          c: bindVariable('range'),
          d: bindVariable('other'),
          e: bindVariable('period.start'),
          f: bindVariable('.from'),
        },
        {},
        variables,
      ),
    ).toEqual({ ok: false, missing: [], missingVariables: ['range', 'other', 'period', '.from'] });
  });

  it('reports missing context and missing variables side by side', () => {
    expect(
      resolveParams(
        { a: bind('storeId'), b: bindVariable('nope'), c: bindVariable('region') },
        {},
        variables,
      ),
    ).toEqual({ ok: false, missing: ['storeId'], missingVariables: ['nope'] });
  });

  it('never reads a variable for $ctx or context for $var', () => {
    expect(
      resolveParams(
        { a: bindVariable('storeId'), b: bind('region') },
        { storeId: 's1' },
        variables,
      ),
    ).toEqual({ ok: false, missing: ['region'], missingVariables: ['storeId'] });
    expect(
      resolveParams(
        { a: bindVariable('shared'), b: bind('shared') },
        { shared: 'from context' },
        { shared: 'from variables' },
      ),
    ).toEqual({ ok: true, params: { a: 'from variables', b: 'from context' } });
  });

  it('has no variables when called with two arguments', () => {
    expect(resolveParams({ a: bindVariable('region') }, { region: 'north' })).toEqual({
      ok: false,
      missing: [],
      missingVariables: ['region'],
    });
    expect(resolveParams({ a: bindVariable('region', 'all'), b: 1 }, {})).toEqual({
      ok: true,
      params: { a: 'all', b: 1 },
    });
  });

  it('keeps an object with both $ctx and $var, or with extra keys, as a literal', () => {
    const literals = {
      both: { $ctx: 'storeId', $var: 'region' },
      extra: { $var: 'region', note: 'x' },
      nested: { inner: { $var: 'region' } },
    };
    expect(resolveParams(literals, { storeId: 's1' }, variables)).toEqual({
      ok: true,
      params: literals,
    });
  });

  it('does not read through the prototype chain', () => {
    for (const name of [
      'constructor',
      'toString',
      '__proto__',
      'period.__proto__',
      'region.length',
    ]) {
      expect(resolveParams({ a: bindVariable(name) }, {}, variables)).toEqual({
        ok: false,
        missing: [],
        missingVariables: [name.split('.')[0]],
      });
    }
  });
});

describe('contextPaths', () => {
  it('ignores variable bindings', () => {
    expect(contextPaths({ a: bindVariable('region'), b: bind('storeId') })).toEqual(['storeId']);
  });

  it('lists each bound path once', () => {
    expect(contextPaths({ a: bind('x'), b: 1, c: bind('y.z'), d: bind('x') })).toEqual([
      'x',
      'y.z',
    ]);
  });
});

describe('paramsSchema', () => {
  it('accepts JSON values and bindings', () => {
    expect(
      paramsSchema.safeParse({ a: 1, b: 'x', c: null, d: [true], e: { f: bind('g', 1) } }).success,
    ).toBe(true);
  });

  it('rejects values that are not JSON', () => {
    expect(paramsSchema.safeParse({ a: new Date() }).success).toBe(false);
    expect(paramsSchema.safeParse({ a: () => 1 }).success).toBe(false);
  });
});
