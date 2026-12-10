import { defineDataSource } from '@tileloom/react';
import * as z from 'zod';

// Sample orders for October and November 2026, kept in memory.
// In your app, each `query` below calls your API with the same params instead.
interface Order {
  id: string;
  date: string;
  region: 'north' | 'south';
  product: string;
  total: number;
}

const PRODUCTS = ['Espresso beans', 'Filter papers', 'Grinder', 'Kettle', 'Mug'];
const ORDERS: Order[] = [];
for (let day = 0; day < 61; day++) {
  const date = new Date(Date.UTC(2026, 9, 1 + day)).toISOString().slice(0, 10);
  for (const region of ['north', 'south'] as const) {
    const count = region === 'north' ? 3 + ((day * 7) % 5) : 1 + ((day * 3) % 4);
    for (let n = 0; n < count; n++) {
      const seed = day * 13 + n * 7 + (region === 'north' ? 0 : 5);
      ORDERS.push({
        id: `#${1000 + ORDERS.length}`,
        date,
        region,
        product: PRODUCTS[seed % PRODUCTS.length]!,
        total: 12 + ((seed * 37) % 180),
      });
    }
  }
}

// What a widget can ask for. Only `region` is required; a param that is left out doesn't filter.
// Dates are 'YYYY-MM-DD' strings, and `minTotal` also accepts null for "no minimum".
const paramsSchema = z.object({
  region: z.enum(['north', 'south']).meta({ title: 'Region' }),
  from: z.string().optional().meta({ title: 'From date' }),
  to: z.string().optional().meta({ title: 'To date' }),
  search: z.string().optional().meta({ title: 'Product contains' }),
  minTotal: z.number().nullable().optional().meta({ title: 'Minimum total' }),
});

function matching({ region, from, to, search, minTotal }: z.infer<typeof paramsSchema>) {
  const text = search?.trim().toLowerCase() ?? '';
  return ORDERS.filter(
    (order) =>
      order.region === region &&
      (!from || order.date >= from) &&
      (!to || order.date <= to) &&
      order.product.toLowerCase().includes(text) &&
      order.total >= (minTotal ?? 0),
  );
}

export const orderCount = defineDataSource({
  id: 'order-count',
  name: 'Number of orders',
  returns: 'scalar',
  paramsSchema,
  async query(params) {
    return { value: matching(params).length };
  },
});

export const ordersPerDay = defineDataSource({
  id: 'orders-per-day',
  name: 'Orders per day',
  returns: 'series',
  paramsSchema,
  async query(params) {
    const perDay = new Map<string, number>();
    for (const order of matching(params)) {
      perDay.set(order.date, (perDay.get(order.date) ?? 0) + 1);
    }
    return {
      x: { type: 'date' },
      series: [{ key: 'orders', label: 'Orders', points: [...perDay] }],
    };
  },
});

export const orderList = defineDataSource({
  id: 'order-list',
  name: 'Order list',
  returns: 'table',
  paramsSchema,
  async query(params) {
    return {
      columns: [
        { key: 'id', label: 'Order', type: 'string' },
        { key: 'date', label: 'Date', type: 'date' },
        { key: 'product', label: 'Product', type: 'string' },
        { key: 'total', label: 'Total', type: 'number' },
      ],
      rows: matching(params).map(({ id, date, product, total }) => ({ id, date, product, total })),
    };
  },
});
