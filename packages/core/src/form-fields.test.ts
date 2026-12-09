import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import * as zm from 'zod/mini';
import { bindableKeys, describeFields } from './forms';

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
