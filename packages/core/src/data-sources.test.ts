import { describe, expect, expectTypeOf, it } from 'vitest';
import * as z from 'zod';
import * as zm from 'zod/mini';
import {
  createDataSourceRegistry,
  dataSourcesForShapes,
  defineDataSource,
  type QueryContext,
} from './data-sources';

const context: QueryContext = { signal: new AbortController().signal, context: {} };

const orders = defineDataSource({
  id: 'orders-by-day',
  name: 'Orders by day',
  returns: 'series',
  paramsSchema: z.object({ customerId: z.string(), days: z.number().default(30) }),
  async query(params) {
    return {
      x: { type: 'number' },
      series: [{ key: params.customerId, points: [[params.days, 1]] }],
    };
  },
});

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: zm.object({ currency: zm.string() }),
  async query(params) {
    return { value: 10, unit: params.currency };
  },
});

const topCustomers = defineDataSource({
  id: 'top-customers',
  name: 'Top customers',
  returns: 'table',
  async query() {
    return { columns: [{ key: 'name', type: 'string' }], rows: [{ name: 'A' }] };
  },
});

describe('defineDataSource', () => {
  it('returns the definition unchanged', async () => {
    expect(orders.id).toBe('orders-by-day');
    await expect(orders.query({ customerId: 'c1', days: 7 }, context)).resolves.toEqual({
      x: { type: 'number' },
      series: [{ key: 'c1', points: [[7, 1]] }],
    });
  });

  it('infers query params from a Zod or Zod Mini schema', () => {
    expectTypeOf(orders.query).parameter(0).toEqualTypeOf<{ customerId: string; days: number }>();
    expectTypeOf(revenue.query).parameter(0).toEqualTypeOf<{ currency: string }>();
  });

  it('requires query to return the declared shape', () => {
    defineDataSource({
      id: 'wrong',
      name: 'Wrong',
      returns: 'scalar',
      // @ts-expect-error a table is not a scalar result
      async query() {
        return { columns: [], rows: [] };
      },
    });
  });
});

describe('data source registry', () => {
  const registry = createDataSourceRegistry([orders, revenue, topCustomers]);

  it('looks sources up by id', () => {
    expect(registry.get('revenue')).toBe(revenue);
  });

  it('filters by accepted shapes, in registration order', () => {
    expect(dataSourcesForShapes(registry, ['table', 'series']).map((s) => s.id)).toEqual([
      'orders-by-day',
      'top-customers',
    ]);
    expect(dataSourcesForShapes(registry, [])).toEqual([]);
  });

  it('rejects duplicate ids', () => {
    expect(() => createDataSourceRegistry([revenue, revenue])).toThrow('Duplicate data source id');
  });
});
