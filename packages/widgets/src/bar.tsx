import { useCallback, useMemo } from 'react';
import * as z from 'zod';
import type { ComposeOption } from 'echarts/core';
import type { BarSeriesOption } from 'echarts/charts';
import type {
  GridComponentOption,
  LegendComponentOption,
  TooltipComponentOption,
} from 'echarts/components';
import { ChartColumn } from 'lucide-react';
import { defineWidgetType, type SeriesResult, type WidgetProps } from '@tileloom/react';
import {
  baseOption,
  categoryAxisStyle,
  ChartBody,
  defaultChartLabels,
  formatX,
  isolate,
  numberFormatShape,
  plottedOf,
  valueAxisStyle,
  type ChartLabels,
} from './charts/cartesian';
import { useStable } from './charts/DataTable';
import { seriesOf, xFor } from './charts/series';
import type { LoadECharts } from './charts/EChart';
import type { ChartTheme } from './charts/theme';

// ECharts is downloaded when the first bar chart draws, once per page (decision 196). A
// failed download stays failed until the page reloads.
let engine: ReturnType<LoadECharts> | undefined;
const load = () => (engine ??= import('./charts/echarts-bar'));

type BarOption = ComposeOption<
  BarSeriesOption | GridComponentOption | LegendComponentOption | TooltipComponentOption
>;

export type BarLabels = ChartLabels;
export const defaultBarLabels = defaultChartLabels;

export const barOptionsSchema = z.object({
  horizontal: z
    .boolean()
    .default(false)
    .meta({ title: 'Horizontal bars', description: 'Easier to read with long category names.' }),
  stacked: z
    .boolean()
    .default(false)
    .meta({ title: 'Stack series', description: 'Shows the total of every series as one bar.' }),
  legend: z
    .boolean()
    .default(true)
    .meta({ title: 'Show legend', description: 'Shown when there is more than one series.' }),
  ...numberFormatShape,
});

export type BarOptions = z.output<typeof barOptionsSchema>;

/**
 * The categories in display order. Strings keep the order they first appear in, which is the
 * order the data source chose; dates and numbers are sorted.
 */
function categoriesOf(results: readonly SeriesResult[], locale: string | undefined) {
  const seen = new Map<string, { label: string; sort: number | string }>();
  for (const result of results) {
    for (const series of result.series) {
      for (const [x] of series.points) {
        const key = String(xFor(result, x));
        if (!seen.has(key)) {
          seen.set(key, { label: formatX(result, x, locale), sort: xFor(result, x) });
        }
      }
    }
  }
  const entries = [...seen.entries()];
  if (results[0]?.x.type !== 'string') {
    entries.sort(([, a], [, b]) => Number(a.sort) - Number(b.sort));
  }
  return entries;
}

/** Builds the ECharts option. Pure, so it's tested without a browser. */
export function barChartOption(
  results: readonly SeriesResult[],
  options: BarOptions,
  theme: ChartTheme,
  locale?: string,
): BarOption {
  const plotted = plottedOf(results);
  const first = results[0];
  const categories = categoriesOf(results, locale);
  const index = new Map(categories.map(([key], position) => [key, position]));
  const categoryAxis = {
    ...categoryAxisStyle(first, theme),
    type: 'category' as const,
    // Strings come from the data; formatted dates and numbers are left as they are.
    data: categories.map(([, { label }]) => (first?.x.type === 'string' ? isolate(label) : label)),
    // Horizontal bars read top to bottom in the data's order.
    ...(options.horizontal && { inverse: true }),
  };
  const valueAxis = valueAxisStyle(options, locale, theme);
  // Rounded ends only where a bar ends: on the outside of a stack they'd look like gaps.
  const radius = options.stacked ? 0 : options.horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0];

  return {
    ...baseOption(theme, options.legend && plotted.length > 1, options, locale),
    xAxis: options.horizontal ? valueAxis : categoryAxis,
    yAxis: options.horizontal ? categoryAxis : valueAxis,
    series: plotted.map((series) => {
      const values: (number | null)[] = categories.map(() => null);
      for (const [x, y] of series.points) {
        values[index.get(String(xFor(series.result, x)))!] = y;
      }
      return {
        type: 'bar',
        name: isolate(series.name),
        data: values,
        barMaxWidth: 48,
        itemStyle: { borderRadius: radius },
        ...(options.stacked && { stack: 'total' }),
      };
    }),
  };
}

function BarChartWidget({
  data,
  options,
  labels,
  locale,
}: WidgetProps<BarOptions> & { labels: BarLabels; locale?: string }) {
  const results = useStable(seriesOf(data.primary));
  const plotted = useMemo(() => plottedOf(results), [results]);
  const option = useCallback(
    (theme: ChartTheme) => barChartOption(results, options, theme, locale),
    [results, options, locale],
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

export interface BarWidgetConfig {
  labels?: Partial<BarLabels>;
  /** BCP 47 locale for numbers and dates. Defaults to the browser's. */
  locale?: string;
}

/** Builds the bar chart widget type, with your own text and locale. */
export function createBarWidget({ labels, locale }: BarWidgetConfig = {}) {
  const allLabels = { ...defaultBarLabels, ...labels };
  return defineWidgetType({
    type: 'bar',
    name: 'Bar chart',
    description: 'Compares values across categories, side by side or stacked.',
    icon: <ChartColumn aria-hidden size={16} />,
    inputs: {
      primary: { label: 'Bars', shapes: ['series'] },
    },
    optionsSchema: barOptionsSchema,
    defaultSize: { w: 6, h: 5 },
    minSize: { w: 3, h: 3 },
    component: (props: WidgetProps<BarOptions>) => (
      <BarChartWidget {...props} labels={allLabels} {...(locale !== undefined && { locale })} />
    ),
  });
}

/** The bar chart with English text and the browser's locale. */
export const bar = createBarWidget();
