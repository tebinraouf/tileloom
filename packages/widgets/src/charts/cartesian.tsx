import { useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import * as z from 'zod';
import type { SeriesResult } from '@tileloom/react';
import { formatDate, formatValue, type FormatOptions } from '../format';
import { DataTable } from './DataTable';
import { EChart, type LoadECharts } from './EChart';
import { toTime, xFor, type XValue } from './series';
import type { ChartTheme } from './theme';

/** The text charts show, apart from what the data brings. */
export interface ChartLabels {
  /** Caption of the table screen readers get instead of the chart. */
  dataTable: string;
  /** Heading of the x column when the result gives no `x.label`. */
  xAxis: string;
  moreRows: (shown: number, total: number) => string;
  /** Shown in place of the chart when its drawing code couldn't be downloaded. */
  chartFailed: string;
}

export const defaultChartLabels: ChartLabels = {
  dataTable: 'Chart data',
  xAxis: 'x',
  moreRows: (shown, total) => `first ${shown} of ${total} rows`,
  chartFailed: "Couldn't show this chart. Reload the page to try again.",
};

/** Number format options every chart has. */
export const numberFormatShape = {
  format: z
    .enum(['number', 'percent', 'currency'])
    .default('number')
    .meta({ title: 'Format', description: 'Percent expects ratios: 0.25 shows as 25%.' }),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/, 'Use a three-letter currency code, like USD')
    .optional()
    .meta({ title: 'Currency' }),
  decimals: z.int().min(0).max(6).optional().meta({ title: 'Decimal places' }),
};

export interface NumberFormat {
  format: 'number' | 'percent' | 'currency';
  currency?: string | undefined;
  decimals?: number | undefined;
}

/** One line or bar series, flattened out of the results of a slot. */
export interface Plotted {
  name: string;
  result: SeriesResult;
  points: SeriesResult['series'][number]['points'];
  dashed: boolean;
}

export function plottedOf(results: readonly SeriesResult[], dashed = false): Plotted[] {
  return results.flatMap((result) =>
    result.series.map((series) => ({
      name: series.label ?? series.key,
      result,
      points: series.points,
      dashed,
    })),
  );
}

/**
 * Wraps text from the data in a first-strong isolate (FSI … PDI), so a name such as `مبيعات Q1`
 * keeps its own reading order inside the left-to-right chart.
 */
export const isolate = (text: string) => `\u2068${text}\u2069`;

/** Formats chart values; compact for axis labels (`1.5M`), in full for tooltips and tables. */
export function formatterFor(options: NumberFormat, locale: string | undefined, compact: boolean) {
  const formatting: FormatOptions = {
    format: options.format,
    compact,
    ...(options.currency !== undefined && { currency: options.currency }),
    ...(options.decimals !== undefined && !compact && { decimals: options.decimals }),
    ...(locale !== undefined && { locale }),
  };
  return (value: unknown) => (typeof value === 'number' ? formatValue(value, formatting) : '–');
}

export function formatX(result: SeriesResult, value: XValue, locale: string | undefined): string {
  if (result.x.type !== 'date') return String(value);
  const time = toTime(value);
  if (Number.isNaN(time)) return String(value);
  return formatDate(new Date(time), locale);
}

/** The option parts every chart shares: colors, font, grid, legend and tooltip. */
export function baseOption(
  theme: ChartTheme,
  showLegend: boolean,
  options: NumberFormat,
  locale: string | undefined,
) {
  return {
    animationDuration: 300,
    color: theme.palette,
    textStyle: { color: theme.text, fontFamily: theme.fontFamily },
    grid: { left: 8, right: 16, top: showLegend ? 36 : 12, bottom: 8, containLabel: true },
    legend: {
      show: showLegend,
      top: 0,
      // At the start of the line: top right in a right-to-left page, swatch right of its name.
      // 11 is the grid's right (16) less the legend's own padding (5), so the last name ends
      // where the plot does. Items keep the series order, left to right, as the plot does.
      ...(theme.rtl ? { right: 11, align: 'right' as const } : { left: 0 }),
      icon: 'roundRect',
      itemWidth: 12,
      itemHeight: 4,
      textStyle: { color: theme.text },
    },
    tooltip: {
      trigger: 'axis' as const,
      // Drawn inside the SVG instead of as HTML, so series names from a data source are
      // never parsed as markup.
      renderMode: 'richText' as const,
      backgroundColor: theme.popover,
      borderColor: theme.border,
      textStyle: { color: theme.popoverText },
      valueFormatter: formatterFor(options, locale, false),
    },
  };
}

/** Styling for the axis the data is laid out along. */
export function categoryAxisStyle(first: SeriesResult | undefined, theme: ChartTheme) {
  return {
    ...(first?.x.label !== undefined && {
      name: isolate(first.x.label),
      nameLocation: 'middle' as const,
      nameGap: 28,
    }),
    axisLine: { lineStyle: { color: theme.border } },
    axisTick: { show: false },
    axisLabel: { color: theme.muted, hideOverlap: true },
    splitLine: { show: false },
  };
}

/** Styling for the axis the values are measured on. */
export function valueAxisStyle(
  options: NumberFormat,
  locale: string | undefined,
  theme: ChartTheme,
) {
  return {
    type: 'value' as const,
    axisLabel: { color: theme.muted, formatter: formatterFor(options, locale, true) },
    splitLine: { lineStyle: { color: theme.border } },
  };
}

/** One row per x value, one column per series, for the screen-reader table. */
export function chartTable(
  plotted: readonly Plotted[],
  options: NumberFormat,
  labels: ChartLabels,
  locale?: string,
) {
  const format = formatterFor(options, locale, false);
  const rows = new Map<string, string[]>();
  plotted.forEach((series, column) => {
    for (const [x, y] of series.points) {
      const key = String(xFor(series.result, x));
      if (!rows.has(key)) {
        rows.set(key, [formatX(series.result, x, locale), ...plotted.map(() => '–')]);
      }
      rows.get(key)![column + 1] = format(y);
    }
  });
  return {
    columns: [plotted[0]?.result.x.label ?? labels.xAxis, ...plotted.map((series) => series.name)],
    rows: [...rows.values()],
  };
}

/** The chart plus its screen-reader table. */
export function ChartBody({
  option,
  load,
  plotted,
  options,
  labels,
  locale,
}: {
  option: (theme: ChartTheme) => EChartsCoreOption;
  /** Downloads the chart type's drawing code. */
  load: LoadECharts;
  plotted: readonly Plotted[];
  options: NumberFormat;
  labels: ChartLabels;
  locale: string | undefined;
}) {
  const table = useMemo(
    () => chartTable(plotted, options, labels, locale),
    [plotted, options, labels, locale],
  );
  return (
    <div className="tl:h-full">
      <EChart option={option} load={load} failed={labels.chartFailed} />
      <DataTable
        caption={labels.dataTable}
        columns={table.columns}
        rows={table.rows}
        limit={50}
        moreRows={labels.moreRows}
      />
    </div>
  );
}
