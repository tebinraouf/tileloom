import { defineDataSource } from '@tileloom/react';
import * as z from 'zod';

/** Sample stores for the demo. All numbers below are generated, not real. */
export const STORES = [
  { id: 'harbor', name: 'Harbor Street' },
  { id: 'oldtown', name: 'Old Town' },
  { id: 'riverside', name: 'Riverside' },
  { id: 'airport', name: 'Airport kiosk' },
] as const;

/** Small seeded PRNG so each store always gets the same sample data. */
function random(seed: string): () => number {
  let h = 2166136261;
  for (const char of seed) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** Waits like a network call would, and stops early if the query is cancelled. */
function latency(signal: AbortSignal, ms = 450): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
}

function dailyOrders(storeId: string, days: number): number[] {
  const next = random(`orders:${storeId}`);
  const base = 40 + next() * 80;
  return Array.from({ length: days * 2 }, (_, day) =>
    Math.round(base + Math.sin(day / 3) * base * 0.18 + (next() - 0.4) * base * 0.35 + day * 0.6),
  );
}

const storeParams = z.object({
  storeId: z.string().describe('Store'),
  days: z.number().int().min(7).max(90).default(30).describe('Days'),
});

export const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: storeParams,
  async query({ storeId, days }, { signal }) {
    await latency(signal);
    const orders = dailyOrders(storeId, days);
    const basket = 18 + random(`basket:${storeId}`)() * 14;
    const sum = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) * basket);
    return {
      value: sum(orders.slice(days)),
      previous: sum(orders.slice(0, days)),
      unit: 'USD',
      label: `Last ${days} days`,
    };
  },
});

export const orders = defineDataSource({
  id: 'daily-orders',
  name: 'Daily orders',
  returns: 'series',
  paramsSchema: storeParams,
  async query({ storeId, days }, { signal }) {
    await latency(signal, 600);
    const start = Date.UTC(2026, 10, 1);
    const points = dailyOrders(storeId, days)
      .slice(days)
      .map((y, day): [Date, number] => [new Date(start + day * 86_400_000), y]);
    return { x: { type: 'date' }, series: [{ key: 'orders', label: 'Orders', points }] };
  },
});

const PRODUCTS = ['Flat white', 'Croissant', 'Cold brew', 'Bagel', 'Chai latte', 'Muffin'];

export const topProducts = defineDataSource({
  id: 'top-products',
  name: 'Top products',
  returns: 'table',
  paramsSchema: z.object({ storeId: z.string(), limit: z.number().int().default(4) }),
  async query({ storeId, limit }, { signal }) {
    await latency(signal, 750);
    const next = random(`products:${storeId}`);
    const rows = PRODUCTS.map((product) => ({ product, sold: Math.round(80 + next() * 900) }))
      .sort((a, b) => b.sold - a.sold)
      .slice(0, limit);
    return {
      columns: [
        { key: 'product', label: 'Product', type: 'string' },
        { key: 'sold', label: 'Sold', type: 'number' },
      ],
      rows,
    };
  },
});
