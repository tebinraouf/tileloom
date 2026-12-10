import * as z from 'zod/mini';

// The checks core's own schemas need, written as plain functions. zod's z.minLength(), z.gte()
// and z.int() each pull a class (and, for z.int(), a table of number formats) into the bundle,
// which costs about 600 bytes of the 12 kB budget. These accept and reject the same values and
// report the same kind of issue at the same path.

/** A string with at least one character. */
export const nonEmpty = z.string().check(
  z.check<string>(({ value, issues }) => {
    if (!value) {
      issues.push({
        code: 'too_small',
        origin: 'string',
        minimum: 1,
        inclusive: true,
        input: value,
      });
    }
  }),
);

/** A number of at least `minimum`. With `whole`, it must also be a safe integer. */
export const atLeast = (minimum: number, whole?: boolean) =>
  z.number().check(
    z.check<number>(({ value, issues }) => {
      if (whole && !Number.isSafeInteger(value)) {
        issues.push({ code: 'invalid_type', expected: 'int', input: value });
      } else if (value < minimum) {
        issues.push({
          code: 'too_small',
          origin: 'number',
          minimum,
          inclusive: true,
          input: value,
        });
      }
    }),
  );
