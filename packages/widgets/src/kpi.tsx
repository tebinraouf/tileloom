import * as z from 'zod';
import { ArrowDown, ArrowUp, Minus, TrendingUp } from 'lucide-react';
import { defineWidgetType, type ShapedResult, type WidgetProps } from '@tileloom/react';
import { changeFrom, formatRatio, formatValue, type FormatOptions } from './format';
import { BDI, isolateNumbers } from './isolate';

/**
 * The KPI card's own text. Pass a partial object to `createKpiWidget` to translate it. The
 * numbers passed to `comparedTo` and `ofTarget` are shown direction-isolated, so they read
 * correctly in a right-to-left page.
 */
export interface KpiLabels {
  /** Read by screen readers before the change. */
  up: string;
  down: string;
  unchanged: string;
  /** Follows the change, e.g. "vs 1,200". */
  comparedTo: (previous: string) => string;
  /** Under the target bar, e.g. "62% of 50,000". */
  ofTarget: (share: string, target: string) => string;
}

export const defaultKpiLabels: KpiLabels = {
  up: 'Up',
  down: 'Down',
  unchanged: 'No change',
  comparedTo: (previous) => `vs ${previous}`,
  ofTarget: (share, target) => `${share} of ${target}`,
};

export const kpiOptionsSchema = z.object({
  format: z.enum(['auto', 'number', 'percent', 'currency']).default('auto').meta({
    title: 'Format',
    description: 'Auto shows currency when the unit is a currency code like USD.',
  }),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/, 'Use a three-letter currency code, like USD')
    .optional()
    .meta({ title: 'Currency', description: "Defaults to the value's unit when it is one." }),
  decimals: z.int().min(0).max(6).optional().meta({ title: 'Decimal places' }),
  compact: z
    .boolean()
    .default(false)
    .meta({ title: 'Short numbers', description: 'Show 1.2K instead of 1,200.' }),
  higherIsBetter: z
    .boolean()
    .default(true)
    .meta({ title: 'Higher is better', description: 'Turn off for costs, errors or wait times.' }),
});

export type KpiOptions = z.output<typeof kpiOptionsSchema>;

const scalarOf = (results: ShapedResult[] | undefined) => {
  const first = results?.[0];
  return first?.shape === 'scalar' ? first.data : undefined;
};

function KpiCard({
  data,
  options,
  labels,
  locale,
}: WidgetProps<KpiOptions> & { labels: KpiLabels; locale?: string }) {
  const result = scalarOf(data.value);
  const target = scalarOf(data.target);
  if (!result) return null;

  const formatting: FormatOptions = {
    ...options,
    ...(result.unit !== undefined && { unit: result.unit }),
    ...(locale !== undefined && { locale }),
  };
  const change = changeFrom(result.value, result.previous);
  const favourable =
    change && change.direction !== 'flat' && (change.direction === 'up') === options.higherIsBetter;
  const share =
    typeof result.value === 'number' && typeof target?.value === 'number' && target.value !== 0
      ? result.value / target.value
      : null;

  const Arrow =
    !change || change.direction === 'flat'
      ? Minus
      : change.direction === 'up'
        ? ArrowUp
        : ArrowDown;

  return (
    <div className="tl:@container tl:flex tl:h-full tl:flex-col tl:justify-center tl:gap-2">
      <p className="tl:text-3xl tl:leading-none tl:font-semibold tl:tabular-nums tl:@xs:text-4xl">
        <bdi className={BDI}>{formatValue(result.value, formatting)}</bdi>
      </p>
      {result.label && <p className="tl:text-sm tl:text-muted-foreground">{result.label}</p>}
      {change && (
        <p className="tl:flex tl:flex-wrap tl:items-center tl:gap-x-1.5 tl:text-sm">
          <span
            className={
              change.direction === 'flat'
                ? 'tl:inline-flex tl:items-center tl:gap-0.5 tl:text-muted-foreground'
                : favourable
                  ? 'tl:inline-flex tl:items-center tl:gap-0.5 tl:font-medium'
                  : 'tl:inline-flex tl:items-center tl:gap-0.5 tl:font-medium tl:text-destructive'
            }
          >
            <Arrow aria-hidden size={14} />
            <span className="tl:sr-only">
              {change.direction === 'up'
                ? labels.up
                : change.direction === 'down'
                  ? labels.down
                  : labels.unchanged}
            </span>
            {change.direction !== 'flat' && (
              <bdi className={BDI}>
                {change.ratio !== null
                  ? formatRatio(change.ratio, locale)
                  : formatValue(change.difference, formatting)}
              </bdi>
            )}
          </span>
          <span className="tl:text-muted-foreground">
            {isolateNumbers(labels.comparedTo, formatValue(result.previous, formatting))}
          </span>
        </p>
      )}
      {share !== null && (
        <div className="tl:flex tl:flex-col tl:gap-1">
          <div aria-hidden className="tl:h-1.5 tl:overflow-hidden tl:rounded-full tl:bg-muted">
            <div
              className="tl:h-full tl:rounded-full tl:bg-foreground/70"
              style={{ width: `${Math.min(Math.max(share, 0), 1) * 100}%` }}
            />
          </div>
          <p className="tl:text-xs tl:text-muted-foreground">
            {isolateNumbers(
              labels.ofTarget,
              formatValue(share, { format: 'percent', ...(locale !== undefined && { locale }) }),
              formatValue(target!.value, formatting),
            )}
          </p>
        </div>
      )}
    </div>
  );
}

export interface KpiWidgetConfig {
  labels?: Partial<KpiLabels>;
  /** BCP 47 locale for numbers. Defaults to the browser's. */
  locale?: string;
}

/** Builds the KPI card widget type, with your own text and locale. */
export function createKpiWidget({ labels, locale }: KpiWidgetConfig = {}) {
  const allLabels = { ...defaultKpiLabels, ...labels };
  return defineWidgetType({
    type: 'kpi',
    name: 'KPI',
    description: 'One number, with its change and an optional target.',
    icon: <TrendingUp aria-hidden size={16} />,
    inputs: {
      value: { label: 'Value', shapes: ['scalar'] },
      target: { label: 'Target', shapes: ['scalar'], required: false },
    },
    optionsSchema: kpiOptionsSchema,
    defaultSize: { w: 3, h: 3 },
    minSize: { w: 2, h: 2 },
    component: (props: WidgetProps<KpiOptions>) => (
      <KpiCard {...props} labels={allLabels} {...(locale !== undefined && { locale })} />
    ),
  });
}

/** The KPI card with English text and the browser's locale. */
export const kpi = createKpiWidget();
