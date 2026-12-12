import { defineDataSource } from '@tileloom/core';
import * as z from 'zod';
import { getItemsPerDay, getRevenue, getTopProducts, type ApiResult } from '../shared/handlers.ts';
import type { User } from '../shared/session.ts';

// The server's side of client/data-sources.ts: the same three ids and the same results, without
// a request. Each calls the function its route calls, as the signed-in user, so the same checks
// run. Keep the two files in step: tileloom matches them by id and params.

// Only the store is named here. The handler checks it, and the filters, for this user. That is
// looser than the schema in client/data-sources.ts: `limit: "3"` is fetched here, and refused by
// the browser's data source.
const params = z.looseObject({ storeId: z.string() });

/** What a 200 carried. Anything else is thrown, and that tile loads in the browser instead. */
function body<T>(result: ApiResult): T {
  if (result.status !== 200) throw new Error(`The server answered ${result.status}.`);
  return result.body as T;
}

/** The data sources for one request. `user` comes from the session, never from the request. */
export function serverDataSources(user: User) {
  const revenue = defineDataSource({
    id: 'revenue',
    name: 'Revenue',
    returns: 'scalar',
    paramsSchema: params,
    async query({ storeId, ...filters }) {
      const { total, previousTotal } = body<{ total: number; previousTotal?: number }>(
        getRevenue(user, storeId, filters),
      );
      return { value: total, previous: previousTotal, unit: 'USD' };
    },
  });

  const itemsPerDay = defineDataSource({
    id: 'items-per-day',
    name: 'Items sold per day',
    returns: 'series',
    paramsSchema: params,
    async query({ storeId, ...filters }) {
      const { days } = body<{ days: { date: string; items: number }[] }>(
        getItemsPerDay(user, storeId, filters),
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
    paramsSchema: params,
    async query({ storeId, ...filters }) {
      const { products } = body<{ products: { product: string; sold: number }[] }>(
        getTopProducts(user, storeId, filters),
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

  return [revenue, itemsPerDay, topProducts];
}
