import { defineDataSource } from '@tileloom/react';
import * as z from 'zod';
import { categorySchema } from '../shared/catalog.ts';
import { api } from './api.ts';

// Data sources are your code calling your API. tileloom never makes a request itself. The
// server decides what this user may read; the `storeId` sent here is checked there, not trusted.

const params = z.object({
  storeId: z.string().meta({ title: 'Store' }),
  category: categorySchema.default('all').meta({ title: 'Category' }),
  from: z.string().optional().meta({ title: 'From date' }),
  to: z.string().optional().meta({ title: 'To date' }),
});
type Params = z.infer<typeof params> & { limit?: number };

/** Asks one of a store's endpoints, with the filters in the query string. */
function get<T>(resource: string, { storeId, ...filters }: Params, signal: AbortSignal) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value !== undefined) query.set(name, String(value));
  }
  return api<T>(`/api/stores/${encodeURIComponent(storeId)}/${resource}?${query}`, { signal });
}

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: params,
  async query(input, { signal }) {
    const { total, previousTotal } = await get<{ total: number; previousTotal?: number }>(
      'revenue',
      input,
      signal,
    );
    return { value: total, previous: previousTotal, unit: 'USD' };
  },
});

const itemsPerDay = defineDataSource({
  id: 'items-per-day',
  name: 'Items sold per day',
  returns: 'series',
  paramsSchema: params,
  async query(input, { signal }) {
    const { days } = await get<{ days: { date: string; items: number }[] }>(
      'items-per-day',
      input,
      signal,
    );
    return {
      x: { type: 'date' },
      series: [
        { key: 'items', label: 'Items sold', points: days.map((day) => [day.date, day.items]) },
      ],
    };
  },
});

const topProducts = defineDataSource({
  id: 'top-products',
  name: 'Top products',
  returns: 'table',
  paramsSchema: params.extend({
    limit: z.number().int().min(1).max(6).default(5).meta({ title: 'Rows' }),
  }),
  async query(input, { signal }) {
    const { products } = await get<{ products: { product: string; sold: number }[] }>(
      'top-products',
      input,
      signal,
    );
    return {
      columns: [
        { key: 'product', label: 'Product', type: 'string' },
        { key: 'sold', label: 'Sold', type: 'number' },
      ],
      rows: products,
    };
  },
});

export const dataSources = [revenue, itemsPerDay, topProducts];
