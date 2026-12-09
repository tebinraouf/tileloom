import { useCallback, useMemo } from 'react';
import * as z from 'zod';
import { use as registerECharts, type ComposeOption } from 'echarts/core';
import { LineChart, type LineSeriesOption } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  type GridComponentOption,
  type LegendComponentOption,
  type TooltipComponentOption,
} from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { ChartLine } from 'lucide-react';
import { defineWidgetType, type SeriesResult, type WidgetProps } from '@tileloom/react';
import { DataTable, useStable } from './charts/DataTable';
import { EChart } from './charts/EChart';
import { seriesOf, toTime, xFor, type XValue } from './charts/series';
import type { ChartTheme } from './charts/theme';
import { formatValue, type FormatOptions } from './format';

registerECharts([LineChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

type LineOption = ComposeOption<
  LineSeriesOption | GridComponentOption | LegendComponentOption | TooltipComponentOption
>;

export interface LineLabels {
  /** Caption of the table screen readers get instead of the chart. */
  dataTable: string;
  /** Heading of the x column when the result gives no `x.label`. */
  xAxis: string;
  moreRows: (shown: number, total: number) => string;
}

export const defaultLineLabels: LineLabels = {
  dataTable: 'Chart data',
  xAxis: 'x',
  moreRows: (shown, total) => `first ${shown} of ${total} rows`,
};

export const lineOptionsSchema = z.object({
  smooth: z.boolean().default(false).meta({ title: 'Smooth lines' }),
  area: z.boolean().default(false).meta({ title: 'Fill under lines' }),
  legend: z
    .boolean()
    .default(true)
    .meta({ title: 'Show legend', description: 'Shown when there is more than one line.' }),
  startAtZero: z
    .boolean()
    .default(false)
    .meta({ title: 'Start at zero', description: 'Otherwise the axis fits the data.' }),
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
});

export type LineOptions = z.output<typeof lineOptionsSchema>;

/** Lines with fewer points than this show a dot on each point. */
const MAX_POINTS_WITH_SYMBOLS = 40;

interface Line {
  name: string;
  result: SeriesResult;
  points: SeriesResult['series'][number]['points'];
  dashed: boolean;
}

function linesOf(primary: readonly SeriesResult[], compare: readonly SeriesResult[]): Line[] {
  const lines = (results: readonly SeriesResult[], dashed: boolean) =>
    results.flatMap((result) =>
      result.series.map((series) => ({
        name: series.label ?? series.key,
        result,
        points: series.points,
        dashed,
      })),
    );
  return [...lines(primary, false), ...lines(compare, true)];
}

function formatterFor(options: LineOptions, locale: string | undefined, compact: boolean) {
  const formatting: FormatOptions = {
    format: options.format,
    compact,
    ...(options.currency !== undefined && { currency: options.currency }),
    ...(options.decimals !== undefined && !compact && { decimals: options.decimals }),
    ...(locale !== undefined && { locale }),
  };
  return (value: unknown) => (typeof value === 'number' ? formatValue(value, formatting) : '–');
}

/** Builds the ECharts option. Pure, so it's tested without a browser. */
export function lineChartOption(
  primary: readonly SeriesResult[],
  compare: readonly SeriesResult[],
  options: LineOptions,
  theme: ChartTheme,
  locale?: string,
): LineOption {
  const lines = linesOf(primary, compare);
  const first = primary[0] ?? compare[0];
  const xType = first?.x.type ?? 'string';
  const axisType = xType === 'date' ? 'time' : xType === 'number' ? 'value' : 'category';
  const categories =
    axisType === 'category'
      ? [...new Set(lines.flatMap((line) => line.points.map(([x]) => String(x))))]
      : undefined;
  const totalPoints = Math.max(0, ...lines.map((line) => line.points.length));
  const showLegend = options.legend && lines.length > 1;
  const xAxisBase = {
    ...(first?.x.label !== undefined && {
      name: first.x.label,
      nameLocation: 'middle' as const,
      nameGap: 28,
    }),
    axisLine: { lineStyle: { color: theme.border } },
    axisTick: { show: false },
    axisLabel: { color: theme.muted, hideOverlap: true },
    splitLine: { show: false },
  };

  return {
    animationDuration: 300,
    color: theme.palette,
    textStyle: { color: theme.text, fontFamily: theme.fontFamily },
    grid: { left: 8, right: 16, top: showLegend ? 36 : 12, bottom: 8, containLabel: true },
    legend: {
      show: showLegend,
      top: 0,
      left: 0,
      icon: 'roundRect',
      itemWidth: 12,
      itemHeight: 4,
      textStyle: { color: theme.text },
    },
    tooltip: {
      trigger: 'axis',
      // Drawn inside the SVG instead of as HTML, so series names from a data source are
      // never parsed as markup.
      renderMode: 'richText',
      backgroundColor: theme.popover,
      borderColor: theme.border,
      textStyle: { color: theme.popoverText },
      valueFormatter: formatterFor(options, locale, false),
    },
    xAxis:
      categories !== undefined
        ? { ...xAxisBase, type: 'category', data: categories, boundaryGap: false }
        : { ...xAxisBase, type: axisType === 'time' ? 'time' : 'value' },
    yAxis: {
      type: 'value',
      scale: !options.startAtZero,
      axisLabel: { color: theme.muted, formatter: formatterFor(options, locale, true) },
      splitLine: { lineStyle: { color: theme.border } },
    },
    series: lines.map((line) => ({
      type: 'line',
      name: line.name,
      data: line.points.map(([x, y]) => [xFor(line.result, x), y]),
      smooth: options.smooth,
      showSymbol: totalPoints <= MAX_POINTS_WITH_SYMBOLS,
      symbolSize: 5,
      lineStyle: { width: 2, ...(line.dashed && { type: 'dashed' as const }) },
      ...(options.area && !line.dashed && { areaStyle: { opacity: 0.12 } }),
    })),
  };
}

function formatX(result: SeriesResult, value: XValue, locale: string | undefined): string {
  if (result.x.type !== 'date') return String(value);
  const time = toTime(value);
  if (Number.isNaN(time)) return String(value);
  const date = new Date(time);
  const hasTime = date.getHours() + date.getMinutes() + date.getSeconds() > 0;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    ...(hasTime && { timeStyle: 'short' }),
  }).format(date);
}

/** One row per x value, one column per line, for the screen-reader table. */
export function tableOf(
  primary: readonly SeriesResult[],
  compare: readonly SeriesResult[],
  options: LineOptions,
  labels: LineLabels,
  locale?: string,
) {
  const lines = linesOf(primary, compare);
  const first = primary[0] ?? compare[0];
  const format = formatterFor(options, locale, false);
  const rows = new Map<string, string[]>();
  lines.forEach((line, column) => {
    for (const [x, y] of line.points) {
      const key = String(xFor(line.result, x));
      if (!rows.has(key)) {
        rows.set(key, [formatX(line.result, x, locale), ...lines.map(() => '–')]);
      }
      rows.get(key)![column + 1] = format(y);
    }
  });
  return {
    columns: [first?.x.label ?? labels.xAxis, ...lines.map((line) => line.name)],
    rows: [...rows.values()],
  };
}

function LineChartWidget({
  data,
  options,
  labels,
  locale,
}: WidgetProps<LineOptions> & { labels: LineLabels; locale?: string }) {
  const primary = useStable(seriesOf(data.primary));
  const compare = useStable(seriesOf(data.compare));
  const option = useCallback(
    (theme: ChartTheme) => lineChartOption(primary, compare, options, theme, locale),
    [primary, compare, options, locale],
  );
  const table = useMemo(
    () => tableOf(primary, compare, options, labels, locale),
    [primary, compare, options, labels, locale],
  );
  return (
    <div className="tl:h-full">
      <EChart option={option} />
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

export interface LineWidgetConfig {
  labels?: Partial<LineLabels>;
  /** BCP 47 locale for numbers and dates. Defaults to the browser's. */
  locale?: string;
}

/** Builds the line chart widget type, with your own text and locale. */
export function createLineWidget({ labels, locale }: LineWidgetConfig = {}) {
  const allLabels = { ...defaultLineLabels, ...labels };
  return defineWidgetType({
    type: 'line',
    name: 'Line chart',
    description: 'Values over time or another axis, with up to three dashed comparison lines.',
    icon: <ChartLine aria-hidden size={16} />,
    inputs: {
      primary: { label: 'Lines', shapes: ['series'] },
      compare: { label: 'Comparison', shapes: ['series'], required: false, max: 3 },
    },
    optionsSchema: lineOptionsSchema,
    defaultSize: { w: 6, h: 5 },
    minSize: { w: 3, h: 3 },
    component: (props: WidgetProps<LineOptions>) => (
      <LineChartWidget {...props} labels={allLabels} {...(locale !== undefined && { locale })} />
    ),
  });
}

/** The line chart with English text and the browser's locale. */
export const line = createLineWidget();
