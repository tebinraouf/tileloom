import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import * as z4 from 'zod/v4/core';
import type { SeriesResult, ShapedResult, WidgetProps } from '@tileloom/react';
import type * as EChartsCore from 'echarts/core';
import type { ChartTheme } from './charts/theme';
import {
  createLineWidget,
  lineChartOption,
  lineOptionsSchema,
  tableOf,
  defaultLineLabels,
  type LineOptions,
} from './line';

const chart = vi.hoisted(() => ({
  setOption: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
}));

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

const options = (input: Partial<LineOptions> = {}) => z4.parse(lineOptionsSchema, input);

const sales: SeriesResult = {
  x: { type: 'date', label: 'Day' },
  series: [
    {
      key: 'sales',
      label: 'Sales',
      points: [
        ['2026-01-01', 10],
        ['2026-01-02', null],
        ['2026-01-03', 30],
      ],
    },
  ],
};

const lastYear: SeriesResult = {
  x: { type: 'date' },
  series: [{ key: 'last', label: 'Last year', points: [['2026-01-01', 8]] }],
};

describe('lineChartOption', () => {
  it('puts dates on a time axis and keeps gaps', () => {
    const option = lineChartOption([sales], [], options(), theme, 'en-US');
    expect(option.xAxis).toMatchObject({ type: 'time', name: 'Day' });
    expect(option.series).toEqual([
      expect.objectContaining({
        type: 'line',
        name: 'Sales',
        data: [
          [Date.parse('2026-01-01'), 10],
          [Date.parse('2026-01-02'), null],
          [Date.parse('2026-01-03'), 30],
        ],
      }),
    ]);
  });

  it('draws comparison lines dashed and without area fill', () => {
    const option = lineChartOption([sales], [lastYear], options({ area: true }), theme);
    const [main, compare] = option.series as Record<string, unknown>[];
    expect(main).toMatchObject({ areaStyle: { opacity: 0.12 } });
    expect(main!.lineStyle).not.toHaveProperty('type');
    expect(compare).toMatchObject({ name: 'Last year', lineStyle: { type: 'dashed' } });
    expect(compare).not.toHaveProperty('areaStyle');
  });

  it('shows the legend only for more than one line', () => {
    expect(lineChartOption([sales], [], options(), theme).legend).toMatchObject({ show: false });
    expect(lineChartOption([sales], [lastYear], options(), theme).legend).toMatchObject({
      show: true,
    });
    expect(
      lineChartOption([sales], [lastYear], options({ legend: false }), theme).legend,
    ).toMatchObject({ show: false });
  });

  it('uses a category axis for strings, in first-seen order', () => {
    const result: SeriesResult = {
      x: { type: 'string' },
      series: [
        {
          key: 'a',
          points: [
            ['Mon', 1],
            ['Tue', 2],
          ],
        },
        {
          key: 'b',
          points: [
            ['Tue', 3],
            ['Wed', 4],
          ],
        },
      ],
    };
    const option = lineChartOption([result], [], options(), theme);
    expect(option.xAxis).toMatchObject({ type: 'category', data: ['Mon', 'Tue', 'Wed'] });
    expect((option.series as { name: string }[]).map((s) => s.name)).toEqual(['a', 'b']);
  });

  it('uses a value axis for numbers', () => {
    const result: SeriesResult = {
      x: { type: 'number' },
      series: [{ key: 'a', points: [[1, 2]] }],
    };
    expect(lineChartOption([result], [], options(), theme).xAxis).toMatchObject({
      type: 'value',
    });
  });

  it('fits the y axis to the data unless told to start at zero', () => {
    expect(lineChartOption([sales], [], options(), theme).yAxis).toMatchObject({ scale: true });
    expect(lineChartOption([sales], [], options({ startAtZero: true }), theme).yAxis).toMatchObject(
      { scale: false },
    );
  });

  it('formats axis labels compactly and tooltip values in full', () => {
    const option = lineChartOption(
      [sales],
      [],
      options({ format: 'currency', currency: 'EUR', decimals: 2 }),
      theme,
      'en-US',
    );
    const axis = option.yAxis as { axisLabel: { formatter: (v: number) => string } };
    const tooltip = option.tooltip as { valueFormatter: (v: unknown) => string };
    expect(axis.axisLabel.formatter(1_500_000)).toBe('€1.5M');
    expect(tooltip.valueFormatter(1234.5)).toBe('€1,234.50');
    expect(tooltip.valueFormatter(null)).toBe('–');
  });

  it('draws the tooltip as rich text, never HTML', () => {
    expect(lineChartOption([sales], [], options(), theme).tooltip).toMatchObject({
      renderMode: 'richText',
    });
  });

  it('hides point dots on long lines', () => {
    const long: SeriesResult = {
      x: { type: 'number' },
      series: [{ key: 'a', points: Array.from({ length: 41 }, (_, i) => [i, i]) }],
    };
    expect(lineChartOption([sales], [], options(), theme).series).toEqual([
      expect.objectContaining({ showSymbol: true }),
    ]);
    expect(lineChartOption([long], [], options(), theme).series).toEqual([
      expect.objectContaining({ showSymbol: false }),
    ]);
  });

  it('copes with no data', () => {
    const option = lineChartOption([], [], options(), theme);
    expect(option.series).toEqual([]);
    expect(option.xAxis).toMatchObject({ type: 'category', data: [] });
  });
});

describe('tableOf', () => {
  it('lines up every line by x value, with a dash where one has no value', () => {
    const table = tableOf([sales], [lastYear], options(), defaultLineLabels, 'en-US');
    expect(table.columns).toEqual(['Day', 'Sales', 'Last year']);
    expect(table.rows).toEqual([
      ['Jan 1, 2026', '10', '8'],
      ['Jan 2, 2026', '–', '–'],
      ['Jan 3, 2026', '30', '–'],
    ]);
  });

  it('names the x column from the labels when the result has none', () => {
    const table = tableOf([lastYear], [], options(), { ...defaultLineLabels, xAxis: 'Date' });
    expect(table.columns[0]).toBe('Date');
  });
});

describe('line chart widget', () => {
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

  function renderLine(data: Record<string, ShapedResult[]>, widget = createLineWidget()) {
    const Component = widget.component;
    const props: WidgetProps<LineOptions> = {
      widget: { id: 'l', type: 'line', queries: [] },
      data,
      options: options(),
      isRefreshing: false,
    };
    return render(<Component {...props} />);
  }

  it('hands the chart its option and gives screen readers a table', () => {
    const { unmount } = renderLine({ primary: [{ shape: 'series', data: sales }] });
    expect(chart.setOption).toHaveBeenCalledWith(
      expect.objectContaining({ series: [expect.objectContaining({ name: 'Sales' })] }),
      { notMerge: true },
    );
    const table = screen.getByRole('table', { name: 'Chart data' });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    unmount();
    expect(chart.dispose).toHaveBeenCalled();
  });

  it('says when the table leaves rows out', () => {
    const long: SeriesResult = {
      x: { type: 'number' },
      series: [{ key: 'a', points: Array.from({ length: 60 }, (_, i) => [i, i]) }],
    };
    renderLine(
      { primary: [{ shape: 'series', data: long }] },
      createLineWidget({ labels: { dataTable: 'Visits' } }),
    );
    expect(screen.getByRole('table', { name: 'Visits (first 50 of 60 rows)' })).toBeInTheDocument();
  });

  it('does not rebuild the option when the same data comes back', () => {
    const Component = createLineWidget().component;
    const props: WidgetProps<LineOptions> = {
      widget: { id: 'l', type: 'line', queries: [] },
      data: { primary: [{ shape: 'series', data: sales }] },
      options: options(),
      isRefreshing: false,
    };
    const { rerender } = render(<Component {...props} />);
    rerender(<Component {...props} data={{ primary: [...props.data.primary!] }} />);
    expect(chart.setOption).toHaveBeenCalledTimes(1);
  });
});
