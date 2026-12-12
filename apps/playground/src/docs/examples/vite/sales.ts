import { defineDataSource } from '@tileloom/react';

interface Sales {
  total: number;
  previousTotal: number;
  days: { date: string; items: number }[];
}

// A data source is your code calling your API. tileloom never makes a request itself.
// This one asks for a JSON file in public/. `BASE_URL` is "/" unless you set `base` in
// vite.config.ts.
async function getSales(signal: AbortSignal): Promise<Sales> {
  const response = await fetch(`${import.meta.env.BASE_URL}sales.json`, { signal });
  if (!response.ok) throw new Error(`The server answered ${response.status}.`);
  return (await response.json()) as Sales;
}

export const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  // tileloom passes a signal that aborts when the tile goes away or asks again.
  async query(_params, { signal }) {
    const { total, previousTotal } = await getSales(signal);
    return { value: total, previous: previousTotal, unit: 'USD' };
  },
});

export const itemsPerDay = defineDataSource({
  id: 'items-per-day',
  name: 'Items sold per day',
  returns: 'series',
  async query(_params, { signal }) {
    const { days } = await getSales(signal);
    return {
      x: { type: 'date' },
      series: [
        {
          key: 'items',
          label: 'Items sold',
          points: days.map((day): [string, number] => [day.date, day.items]),
        },
      ],
    };
  },
});
