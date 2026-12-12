import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import * as zm from 'zod/mini';
import type { DashboardVariable } from './dashboard';
import { bindableKeys, bindableVariables, describeFields } from './forms';

describe('describeFields', () => {
  it('turns an object schema into form fields', () => {
    const { fields, unsupported } = describeFields(
      z.object({
        label: z.string().meta({ title: 'Label', description: 'Shown above the value' }),
        decimals: z.int().min(0).max(4).default(2),
        ratio: z.number().gt(0),
        compact: z.boolean().optional(),
        trend: z.enum(['up', 'down']),
        size: z.union([z.literal('s'), z.literal('m'), z.literal(3)]),
        tags: z.array(z.string()),
        nested: z.object({ a: z.string() }),
      }),
    );
    expect(fields).toEqual([
      {
        key: 'label',
        label: 'Label',
        description: 'Shown above the value',
        required: true,
        kind: 'text',
      },
      {
        key: 'decimals',
        label: 'decimals',
        required: false,
        defaultValue: 2,
        kind: 'number',
        integer: true,
        min: 0,
        max: 4,
      },
      { key: 'ratio', label: 'ratio', required: true, kind: 'number', integer: false, min: 0 },
      { key: 'compact', label: 'compact', required: false, kind: 'boolean' },
      { key: 'trend', label: 'trend', required: true, kind: 'select', choices: ['up', 'down'] },
      { key: 'size', label: 'size', required: true, kind: 'select', choices: ['s', 'm', 3] },
    ]);
    expect(unsupported).toEqual(['tags', 'nested']);
  });

  it('reads metadata from the wrapper as well as the inner schema', () => {
    const { fields } = describeFields(
      z.object({ prefix: z.string().default('$').describe('Put before the number') }),
    );
    expect(fields[0]).toMatchObject({
      description: 'Put before the number',
      defaultValue: '$',
      required: false,
    });
  });

  it('works with Zod Mini schemas', () => {
    const { fields } = describeFields(
      zm.object({
        region: zm.optional(zm.enum(['eu', 'us'])),
        limit: zm._default(zm.number(), 10),
      }),
    );
    expect(fields).toEqual([
      { key: 'region', label: 'region', required: false, kind: 'select', choices: ['eu', 'us'] },
      {
        key: 'limit',
        label: 'limit',
        required: false,
        defaultValue: 10,
        kind: 'number',
        integer: false,
      },
    ]);
  });

  it('reads a format from the metadata, or else from a string schema', () => {
    const { fields } = describeFields(
      z.object({
        color: z.string().meta({ format: 'color' }),
        view: z.enum(['list', 'grid']).meta({ format: 'radio' }),
        stars: z.number().optional().meta({ format: 'rating' }),
        email: z.email(),
        due: z.iso.date().optional(),
        at: z.iso.datetime(),
        site: z.url(),
        id: z.uuid(),
        contact: z.string().min(3).email(),
        // The metadata wins over the schema's own format, on whichever wrapper it sits.
        phone: z.email().meta({ format: 'phone' }).default('a@b.co'),
        mobile: z.email().default('a@b.co').meta({ format: 'phone' }),
        // Checks that say what the text must look like, not which input to show.
        code: z
          .string()
          .regex(/^[A-Z]+$/)
          .startsWith('A')
          .toLowerCase()
          .uppercase(),
        plain: z.string(),
        // Only a string counts.
        odd: z.string().meta({ format: 7 }),
        count: z.int(),
      }),
    );
    expect(Object.fromEntries(fields.map((field) => [field.key, field.format]))).toEqual({
      color: 'color',
      view: 'radio',
      stars: 'rating',
      email: 'email',
      due: 'date',
      at: 'datetime',
      site: 'url',
      id: 'uuid',
      contact: 'email',
      phone: 'phone',
      mobile: 'phone',
      code: undefined,
      plain: undefined,
      odd: undefined,
      count: undefined,
    });
    // No `format` key at all when there is none.
    expect(fields.find((field) => field.key === 'plain')).toEqual({
      key: 'plain',
      label: 'plain',
      required: true,
      kind: 'text',
    });
  });

  it('reads a format from Zod Mini schemas too', () => {
    const { fields } = describeFields(
      zm.object({
        color: zm.string().register(zm.globalRegistry, { format: 'color' }),
        email: zm.optional(zm.email()),
        contact: zm.string().check(zm.minLength(3), zm.email()),
        code: zm.string().check(zm.regex(/^a/)),
      }),
    );
    expect(fields.map((field) => field.format)).toEqual(['color', 'email', 'email', undefined]);
  });

  it('returns nothing for a missing or non-object schema', () => {
    expect(describeFields(undefined)).toEqual({ fields: [], unsupported: [] });
    expect(describeFields(z.string())).toEqual({ fields: [], unsupported: [] });
  });
});

describe('bindableKeys', () => {
  const { fields: context } = describeFields(
    z.object({
      customer: z.string(),
      region: z.enum(['eu', 'us']),
      size: z.enum(['s', 'm']).or(z.literal(3)),
      year: z.int(),
      compact: z.boolean(),
    }),
  );
  const keysFor = (schema: z.ZodType) =>
    bindableKeys(describeFields(z.object({ p: schema })).fields[0]!, context).map((key) => key.key);

  it('matches params to context keys whose values they accept', () => {
    expect(keysFor(z.string())).toEqual(['customer', 'region']);
    expect(keysFor(z.enum(['eu', 'us', 'apac']))).toEqual(['region']);
    expect(keysFor(z.enum(['eu']))).toEqual([]);
    expect(keysFor(z.number())).toEqual(['year']);
    expect(keysFor(z.boolean())).toEqual(['compact']);
  });
});

describe('bindableVariables', () => {
  const variables: DashboardVariable[] = [
    { name: 'search', type: 'text' },
    { name: 'minTotal', type: 'number' },
    { name: 'region', type: 'select', options: [{ value: 'eu' }, { value: 'us' }] },
    { name: 'plan', type: 'select', options: [{ value: 'free' }, { value: 'eu' }] },
    { name: 'period', type: 'dateRange' },
  ];
  const refsFor = (schema: z.ZodType) =>
    bindableVariables(describeFields(z.object({ p: schema })).fields[0]!, variables).map(
      (entry) => entry.ref,
    );

  it('matches params to variables whose values they accept, in declaration order', () => {
    expect(refsFor(z.string())).toEqual(['search', 'region', 'plan', 'period.from', 'period.to']);
    expect(refsFor(z.number())).toEqual(['minTotal']);
    expect(refsFor(z.enum(['eu', 'us', 'apac']))).toEqual(['region']);
    expect(refsFor(z.enum(['eu']))).toEqual([]);
    // A select of numbers has no variable to read: a select variable's values are strings.
    expect(refsFor(z.literal(1).or(z.literal(2)))).toEqual([]);
    expect(refsFor(z.boolean())).toEqual([]);
  });

  it('says which variable and which end of a date range each ref stands for', () => {
    const [param] = describeFields(z.object({ from: z.string() })).fields;
    expect(bindableVariables(param!, [variables[0]!, variables[4]!])).toEqual([
      { ref: 'search', variable: variables[0] },
      { ref: 'period.from', variable: variables[4], part: 'from' },
      { ref: 'period.to', variable: variables[4], part: 'to' },
    ]);
    expect(bindableVariables(param!, [])).toEqual([]);
  });
});
