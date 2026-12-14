import { useCallback, useMemo } from 'react';
import * as z from 'zod';
import type { ComposeOption } from 'echarts/core';
import type { LineSeriesOption } from 'echarts/charts';
import type {
  GridComponentOption,
  LegendComponentOption,
  TooltipComponentOption,
} from 'echarts/components';
import { ChartLine } from 'lucide-react';
import { defineWidgetType, type SeriesResult, type WidgetProps } from '@tileloom/react';
import {
  baseOption,
  categoryAxisStyle,
  ChartBody,
  defaultChartLabels,
  isolate,
  numberFormatShape,
  plottedOf,
  valueAxisStyle,
  type ChartLabels,
  type Plotted,
} from './charts/cartesian';
import { useStable } from './charts/DataTable';
import { seriesOf, toTime, xFor } from './charts/series';
import { thin } from './charts/thin';
import type { LoadECharts } from './charts/EChart';
import type { ChartTheme } from './charts/theme';

// ECharts is downloaded when the first line chart draws, once per page. A failed download stays
// failed until the page reloads (decision 196).
let engine: ReturnType<LoadECharts> | undefined;
const load = () => (engine ??= import('./charts/echarts-line'));

type LineOption = ComposeOption<
  LineSeriesOption | GridComponentOption | LegendComponentOption | TooltipComponentOption
>;

export type LineLabels = ChartLabels;
export const defaultLineLabels = defaultChartLabels;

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
  ...numberFormatShape,
});

export type LineOptions = z.output<typeof lineOptionsSchema>;

/** Lines with fewer points than this show a dot on each point. */
const MAX_POINTS_WITH_SYMBOLS = 40;

/** Lines longer than this are thinned to it (decision 165). */
export const MAX_LINE_POINTS = 1000;

// Keyed by a series' points, so the chart and its screen-reader table thin a line only once.
const thinned = new WeakMap<object, Plotted['points']>();

function linesOf(primary: readonly SeriesResult[], compare: readonly SeriesResult[]): Plotted[] {
  return [...plottedOf(primary), ...plottedOf(compare, true)].map((line) => {
    let points = thinned.get(line.points);
    if (!points) {
      const type = line.result.x.type;
      points = thin(
        line.points,
        type === 'date' ? ([x]) => toTime(x) : type === 'number' ? ([x]) => Number(x) : (_, i) => i,
        MAX_LINE_POINTS,
      ) as Plotted['points'];
      thinned.set(line.points, points);
    }
    return { ...line, points };
  });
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
      ? [...new Set(lines.flatMap((line) => line.points.map(([x]) => isolate(String(x)))))]
      : undefined;
  const totalPoints = Math.max(0, ...lines.map((line) => line.points.length));
  const xAxisStyle = categoryAxisStyle(first, theme);

  return {
    ...baseOption(theme, options.legend && lines.length > 1, options, locale),
    xAxis:
      categories !== undefined
        ? { ...xAxisStyle, type: 'category', data: categories, boundaryGap: false }
        : { ...xAxisStyle, type: axisType === 'time' ? 'time' : 'value' },
    yAxis: { ...valueAxisStyle(options, locale, theme), scale: !options.startAtZero },
    series: lines.map((line) => ({
      type: 'line',
      name: isolate(line.name),
      // Category x values are matched against the axis data, so they are isolated the same way.
      data: line.points.map(([x, y]) => [
        categories ? isolate(String(x)) : xFor(line.result, x),
        y,
      ]),
      smooth: options.smooth,
      showSymbol: totalPoints <= MAX_POINTS_WITH_SYMBOLS,
      symbolSize: 5,
      lineStyle: { width: 2, ...(line.dashed && { type: 'dashed' as const }) },
      ...(options.area && !line.dashed && { areaStyle: { opacity: 0.12 } }),
    })),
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
  const plotted = useMemo(() => linesOf(primary, compare), [primary, compare]);
  const option = useCallback(
    (theme: ChartTheme) => lineChartOption(primary, compare, options, theme, locale),
    [primary, compare, options, locale],
  );
  return (
    <ChartBody
      option={option}
      load={load}
      plotted={plotted}
      options={options}
      labels={labels}
      locale={locale}
    />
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
