import type { SeriesResult, ShapedResult } from '@tileloom/react';

export type XValue = SeriesResult['series'][number]['points'][number][0];

/** Dates arrive as Date objects, ISO strings or epoch milliseconds. ECharts wants numbers. */
export function toTime(value: XValue): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  return Date.parse(String(value));
}

/** The x value as ECharts reads it for the result's axis type. */
export function xFor(result: SeriesResult, value: XValue): number | string {
  if (result.x.type === 'date') return toTime(value);
  if (result.x.type === 'number') return Number(value);
  return String(value);
}

/** The series results of a slot, skipping anything of another shape. */
export function seriesOf(results: ShapedResult[] | undefined): SeriesResult[] {
  return (results ?? []).flatMap((result) => (result.shape === 'series' ? [result.data] : []));
}
