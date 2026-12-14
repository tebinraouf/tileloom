import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import type * as EChartsCore from 'echarts/core';
import * as z4 from 'zod/v4/core';
import type { SeriesResult, WidgetProps } from '@tileloom/react';
import { isolate } from './charts/cartesian';
import type { ChartTheme } from './charts/theme';
import { barChartOption, barOptionsSchema, createBarWidget, type BarOptions } from './bar';

const chart = vi.hoisted(() => ({ setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() }));

vi.mock('echarts/core', async (original) => ({
  ...(await original<typeof EChartsCore>()),
  init: vi.fn(() => chart),
}));

const theme: ChartTheme = {
  text: 'rgb(10, 10, 10)',
  muted: 'rgb(100, 100, 100)',
  border: 'rgb(220, 220, 220)',
  popover: 'rgb(255, 255, 255)',
  popoverText: 'rgb(10, 10, 10)',
  fontFamily: 'sans-serif',
  palette: ['#111111', '#222222'],
};

const options = (input: Partial<BarOptions> = {}) => z4.parse(barOptionsSchema, input);

const byRegion: SeriesResult = {
  x: { type: 'string', label: 'Region' },
  series: [
    {
      key: 'online',
      label: 'Online',
      points: [
        ['North', 30],
        ['South', 20],
      ],
    },
    {
      key: 'stores',
      label: 'Stores',
      points: [
        ['South', 5],
        ['West', 12],
      ],
    },
  ],
};

type Axis = { type: string; data?: string[]; inverse?: boolean; name?: string };
type Bar = { name: string; data: (number | null)[]; stack?: string; itemStyle: object };

describe('barChartOption', () => {
  it('lines every series up on the same categories, null where one has no value', () => {
    const option = barChartOption([byRegion], options(), theme);
    expect(option.xAxis).toMatchObject({
      type: 'category',
      name: isolate('Region'),
      data: ['North', 'South', 'West'].map(isolate),
    });
    expect(option.yAxis).toMatchObject({ type: 'value' });
    expect((option.series as Bar[]).map((s) => [s.name, s.data])).toEqual([
      [isolate('Online'), [30, 20, null]],
      [isolate('Stores'), [null, 5, 12]],
    ]);
  });

  it('swaps the axes for horizontal bars and keeps the first category on top', () => {
    const option = barChartOption([byRegion], options({ horizontal: true }), theme);
    expect(option.xAxis).toMatchObject({ type: 'value' });
    expect(option.yAxis as Axis).toMatchObject({ type: 'category', inverse: true });
    expect((option.series as Bar[])[0]!.itemStyle).toEqual({ borderRadius: [0, 3, 3, 0] });
  });

  it('stacks series without rounding the ends', () => {
    const series = barChartOption([byRegion], options({ stacked: true }), theme).series as Bar[];
    expect(series.every((s) => s.stack === 'total')).toBe(true);
    expect(series[0]!.itemStyle).toEqual({ borderRadius: 0 });
    const side = barChartOption([byRegion], options(), theme).series as Bar[];
    expect(side[0]).not.toHaveProperty('stack');
    expect(side[0]!.itemStyle).toEqual({ borderRadius: [3, 3, 0, 0] });
  });

  it('sorts dates and labels them in the locale', () => {
    const monthly: SeriesResult = {
      x: { type: 'date' },
      series: [
        {
          key: 'orders',
          points: [
            ['2026-03-01', 3],
            ['2026-01-01', 1],
            ['2026-02-01', 2],
          ],
        },
      ],
    };
    const option = barChartOption([monthly], options(), theme, 'en-US');
    expect((option.xAxis as Axis).data).toEqual(['Jan 1, 2026', 'Feb 1, 2026', 'Mar 1, 2026']);
    expect((option.series as Bar[])[0]!.data).toEqual([1, 2, 3]);
  });

  it('sorts numbers on the category axis', () => {
    const buckets: SeriesResult = {
      x: { type: 'number' },
      series: [
        {
          key: 'n',
          points: [
            [20, 1],
            [10, 2],
          ],
        },
      ],
    };
    expect((barChartOption([buckets], options(), theme).xAxis as Axis).data).toEqual(['10', '20']);
  });

  it('shows the legend only for more than one series, unless turned off', () => {
    const single: SeriesResult = { ...byRegion, series: [byRegion.series[0]!] };
    expect(barChartOption([single], options(), theme).legend).toMatchObject({ show: false });
    expect(barChartOption([byRegion], options(), theme).legend).toMatchObject({ show: true });
    expect(barChartOption([byRegion], options({ legend: false }), theme).legend).toMatchObject({
      show: false,
    });
  });

  it('keeps the legend at the left unless the page reads right to left', () => {
    const today = {
      show: true,
      top: 0,
      left: 0,
      icon: 'roundRect',
      itemWidth: 12,
      itemHeight: 4,
      textStyle: { color: theme.text },
    };
    expect(barChartOption([byRegion], options(), theme).legend).toEqual(today);
    expect(barChartOption([byRegion], options(), { ...theme, rtl: false }).legend).toEqual(today);
    const { left: _left, ...rest } = today;
    expect(barChartOption([byRegion], options(), { ...theme, rtl: true }).legend).toEqual({
      ...rest,
      right: 11,
      align: 'right',
    });
  });

  it('never mirrors the plot in a right-to-left page', () => {
    // Compared as JSON: the axis label formatters are new functions each time.
    const rtl = { ...theme, rtl: true };
    for (const horizontal of [false, true]) {
      const plain = barChartOption([byRegion], options({ horizontal }), theme);
      const mirrored = barChartOption([byRegion], options({ horizontal }), rtl);
      expect(JSON.stringify(mirrored.xAxis)).toBe(JSON.stringify(plain.xAxis));
      expect(JSON.stringify(mirrored.yAxis)).toBe(JSON.stringify(plain.yAxis));
      expect(JSON.stringify(mirrored.grid)).toBe(JSON.stringify(plain.grid));
    }
  });

  it('isolates text from the data but not formatted numbers or dates', () => {
    const mixed: SeriesResult = {
      x: { type: 'string', label: 'المنطقة' },
      series: [{ key: 's', label: 'مبيعات Q1', points: [['الشمال', -500]] }],
    };
    const option = barChartOption([mixed], options(), theme, 'en-US');
    expect((option.xAxis as Axis).data).toEqual(['\u2068الشمال\u2069']);
    expect((option.xAxis as Axis).name).toBe('\u2068المنطقة\u2069');
    expect((option.series as Bar[])[0]!.name).toBe('\u2068مبيعات Q1\u2069');
    const axis = option.yAxis as { axisLabel: { formatter: (v: number) => string } };
    expect(axis.axisLabel.formatter(-500)).toBe('-500');
  });

  it('formats value labels compactly and keeps the tooltip as rich text', () => {
    const option = barChartOption([byRegion], options({ format: 'percent' }), theme, 'en-US');
    const axis = option.yAxis as { axisLabel: { formatter: (v: number) => string } };
    expect(axis.axisLabel.formatter(0.25)).toBe('25%');
    expect(option.tooltip).toMatchObject({ renderMode: 'richText', trigger: 'axis' });
  });

  it('copes with no data', () => {
    const option = barChartOption([], options(), theme);
    expect(option.series).toEqual([]);
    expect((option.xAxis as Axis).data).toEqual([]);
  });
});

describe('bar chart widget', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('draws the chart and gives screen readers a table', async () => {
    const Component = createBarWidget({ labels: { dataTable: 'Sales by region' } }).component;
    const props: WidgetProps<BarOptions> = {
      widget: { id: 'b', type: 'bar', queries: [] },
      data: { primary: [{ shape: 'series', data: byRegion }] },
      options: options(),
      isRefreshing: false,
    };
    render(<Component {...props} />);
    // ECharts arrives through import() (decision 196).
    await waitFor(() =>
      expect(chart.setOption).toHaveBeenCalledWith(
        expect.objectContaining({ series: expect.any(Array) }),
        { notMerge: true },
      ),
    );
    const table = screen.getByRole('table', { name: 'Sales by region' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Region', 'Online', 'Stores']);
    expect(within(table).getAllByRole('row')).toHaveLength(4);
  });
});
