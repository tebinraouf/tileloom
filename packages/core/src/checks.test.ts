import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import * as z from 'zod/mini';
import { atLeast, nonEmpty } from './checks';

// The hand-written checks stand in for zod's own, so they are tested against them.
function agree(mine: z.ZodMiniType, zods: z.ZodMiniType, value: unknown): void {
  const a = mine.safeParse(value);
  const b = zods.safeParse(value);
  expect(a.success).toBe(b.success);
  expect(a.error?.issues[0]?.code).toBe(b.error?.issues[0]?.code);
  expect(a.error?.issues[0]?.message).toBe(b.error?.issues[0]?.message);
  if (a.success) expect(a.data).toBe(value);
}

const values = fc.oneof(
  fc.anything(),
  fc.double(),
  fc.integer({ min: -3, max: 8 }),
  fc.maxSafeInteger(),
  fc.constantFrom('', ' ', 'a', 0, -0, 0.5, 4.999, 5, 2 ** 53, -(2 ** 53), Number.NaN, Infinity),
);

describe('checks', () => {
  it('nonEmpty matches z.string().check(z.minLength(1))', () => {
    const zods = z.string().check(z.minLength(1));
    fc.assert(fc.property(values, (value) => agree(nonEmpty, zods, value)));
  });

  it('atLeast matches z.number().check(z.gte())', () => {
    const zods = z.number().check(z.gte(5));
    fc.assert(fc.property(values, (value) => agree(atLeast(5), zods, value)));
  });

  it.each([0, 1])('a whole atLeast(%i) matches z.int().check(z.gte())', (minimum) => {
    const zods = z.int().check(z.gte(minimum));
    fc.assert(
      fc.property(values, (value) => {
        const a = atLeast(minimum, true).safeParse(value);
        expect(a.success).toBe(zods.safeParse(value).success);
        expect(a.error?.issues[0]?.message).toBe(zods.safeParse(value).error?.issues[0]?.message);
      }),
    );
  });

  it('reports the same issue as zod for a fraction, a small number and an empty string', () => {
    expect(atLeast(0, true).safeParse(1.5).error?.issues).toMatchObject([
      { code: 'invalid_type', expected: 'int', path: [] },
    ]);
    expect(atLeast(5).safeParse(4).error?.issues).toEqual(
      z.number().check(z.gte(5)).safeParse(4).error?.issues,
    );
    expect(nonEmpty.safeParse('').error?.issues).toEqual(
      z.string().check(z.minLength(1)).safeParse('').error?.issues,
    );
  });
});
