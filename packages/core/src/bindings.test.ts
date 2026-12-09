import { describe, expect, it } from 'vitest';
import { bind, contextPaths, isContextBinding, paramsSchema, resolveParams } from './bindings';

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
    expect(resolveParams({ a: bind('unset') }, context)).toEqual({ ok: false, missing: ['unset'] });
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
    ).toEqual({ ok: false, missing: ['orderId', 'customer.missing.deep'] });
  });

  it('does not read through the prototype chain', () => {
    expect(resolveParams({ a: bind('__proto__.polluted') }, {})).toEqual({
      ok: false,
      missing: ['__proto__.polluted'],
    });
    expect(resolveParams({ a: bind('constructor') }, {})).toEqual({
      ok: false,
      missing: ['constructor'],
    });
    expect(resolveParams({ a: bind('customerId.length') }, context)).toEqual({
      ok: false,
      missing: ['customerId.length'],
    });
  });
});

describe('contextPaths', () => {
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
