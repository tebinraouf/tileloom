import { describe, expect, it } from 'vitest';
import type { SeriesResult } from '@tileloom/react';
import { chartTable, defaultChartLabels, formatterFor, plottedOf } from './cartesian';

const sales: SeriesResult = {
  x: { type: 'date', label: 'Day' },
  series: [
    {
      key: 'sales',
      label: 'Sales',
      points: [
        ['2026-01-01', 10],
        ['2026-01-02', null],
        ['2026-01-03T09:30:00', 30],
      ],
    },
  ],
};
const lastYear: SeriesResult = {
  x: { type: 'date' },
  series: [{ key: 'last', points: [['2026-01-01', 8]] }],
};
const format = { format: 'number' as const };

describe('plottedOf', () => {
  it('flattens every series of every result, named by label or key', () => {
    const plotted = plottedOf([sales, lastYear], true);
    expect(plotted.map((p) => [p.name, p.dashed])).toEqual([
      ['Sales', true],
      ['last', true],
    ]);
  });
});

describe('chartTable', () => {
  it('lines up every series by x value, with a dash where one has no value', () => {
    const table = chartTable(plottedOf([sales, lastYear]), format, defaultChartLabels, 'en-US');
    expect(table.columns).toEqual(['Day', 'Sales', 'last']);
    expect(table.rows).toEqual([
      ['Jan 1, 2026', '10', '8'],
      ['Jan 2, 2026', '–', '–'],
      ['Jan 3, 2026, 9:30 AM', '30', '–'],
    ]);
  });

  it('names the x column from the labels when the result has none', () => {
    const table = chartTable(plottedOf([lastYear]), format, {
      ...defaultChartLabels,
      xAxis: 'Date',
    });
    expect(table.columns[0]).toBe('Date');
  });

  it('shows strings and numbers on the x axis as they are', () => {
    const result: SeriesResult = {
      x: { type: 'string' },
      series: [{ key: 'a', points: [['Mon', 1]] }],
    };
    expect(chartTable(plottedOf([result]), format, defaultChartLabels).rows).toEqual([
      ['Mon', '1'],
    ]);
  });
});

describe('formatterFor', () => {
  it('drops decimals when compact and shows a dash for missing values', () => {
    const options = { format: 'number' as const, decimals: 2 };
    expect(formatterFor(options, 'en-US', false)(1234.5)).toBe('1,234.50');
    expect(formatterFor(options, 'en-US', true)(1234.5)).toBe('1.2K');
    expect(formatterFor(options, 'en-US', true)(null)).toBe('–');
  });
});
