// The same in every tileloom example (examples/*/shared). Nothing here is specific to a framework.
import {
  FIRST_DAY,
  LAST_DAY,
  PRODUCTS,
  STORES,
  type ProductName,
  type StoreId,
} from './catalog.ts';

// Sample data, made by arithmetic so every run and every example shows the same numbers. A real
// app reads its database or another service here.

const DAY = 86_400_000;
const START = Date.parse(FIRST_DAY);
/** A 'YYYY-MM-DD' date as a count of days from the first day of the sample data. */
const dayIndex = (date: string) => Math.round((Date.parse(date) - START) / DAY);
const dateOf = (day: number) => new Date(START + day * DAY).toISOString().slice(0, 10);
const LAST = dayIndex(LAST_DAY);

const BASE = [22, 14, 9, 16, 12, 7];

// Sales logged with the form tile, added to the last day. They live in memory and are gone when
// the server restarts. The key is `store:product`, so there are 12 entries at most. The map is
// kept on `globalThis` because a framework may load this file more than once in one process:
// Next.js gives a page and its route handlers a copy each, and the page would miss a sale that
// a route logged. A real app's database doesn't have this problem.
const memory = globalThis as { tileloomExampleSales?: Map<string, number> };
const logged = (memory.tileloomExampleSales ??= new Map<string, number>());

function unitsSold(store: number, day: number, product: number): number {
  const weekend = [0, 6].includes(new Date(START + day * DAY).getUTCDay());
  const sample =
    (BASE[product] ?? 0) +
    ((day * (product + 2) + store * 3) % 7) +
    Math.floor(day / 13) +
    (weekend ? 4 : 0) -
    store * 2;
  const extra =
    day === LAST ? (logged.get(`${STORES[store]?.id}:${PRODUCTS[product]?.name}`) ?? 0) : 0;
  return sample + extra;
}

export interface SalesQuery {
  category: 'all' | 'drinks' | 'food';
  from: string;
  to: string;
}

/** Units sold per product and day: only days in the sample period, only products in the category. */
function rows(storeId: StoreId, category: SalesQuery['category'], from: number, to: number) {
  const store = STORES.findIndex((entry) => entry.id === storeId);
  const result: { day: number; product: number; units: number }[] = [];
  for (let day = Math.max(from, 0); day <= Math.min(to, LAST); day++) {
    PRODUCTS.forEach((entry, product) => {
      if (category === 'all' || entry.category === category) {
        result.push({ day, product, units: unitsSold(store, day, product) });
      }
    });
  }
  return result;
}

const cents = (list: ReturnType<typeof rows>) =>
  list.reduce((sum, row) => sum + row.units * (PRODUCTS[row.product]?.cents ?? 0), 0);

/** Money is summed in cents and returned in dollars. */
export function revenue(storeId: StoreId, { category, from, to }: SalesQuery) {
  const first = dayIndex(from);
  const last = dayIndex(to);
  const before = first - (last - first + 1);
  return {
    total: cents(rows(storeId, category, first, last)) / 100,
    // The same number of days just before `from`, when the sample data covers all of them.
    ...(before >= 0 &&
      first - 1 <= LAST && {
        previousTotal: cents(rows(storeId, category, before, first - 1)) / 100,
      }),
    currency: 'USD',
  };
}

export function itemsPerDay(storeId: StoreId, { category, from, to }: SalesQuery) {
  const days = new Map<number, number>();
  for (const row of rows(storeId, category, dayIndex(from), dayIndex(to))) {
    days.set(row.day, (days.get(row.day) ?? 0) + row.units);
  }
  return { days: [...days].map(([day, items]) => ({ date: dateOf(day), items })) };
}

export function topProducts(storeId: StoreId, { category, from, to }: SalesQuery, limit: number) {
  const sold = new Map<number, number>();
  for (const row of rows(storeId, category, dayIndex(from), dayIndex(to))) {
    sold.set(row.product, (sold.get(row.product) ?? 0) + row.units);
  }
  const products = [...sold]
    .map(([product, units]) => ({ product: PRODUCTS[product]?.name ?? '', sold: units }))
    .sort((a, b) => b.sold - a.sold)
    .slice(0, limit);
  return { products };
}

export function logSale(storeId: StoreId, product: ProductName, quantity: number): void {
  const key = `${storeId}:${product}`;
  logged.set(key, (logged.get(key) ?? 0) + quantity);
}
