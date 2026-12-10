export type NumberFormat = 'auto' | 'number' | 'percent' | 'currency';

export interface FormatOptions {
  /**
   * `auto` shows currency when the unit is a three-letter currency code (USD, EUR…) and a plain
   * number followed by the unit otherwise. `percent` expects a ratio: 0.25 shows as 25%.
   */
  format?: NumberFormat;
  /** Currency code for `currency`. Defaults to the unit when it is one, else USD. */
  currency?: string;
  /** Fixed number of decimal places. */
  decimals?: number;
  /** Short forms such as 1.2K and 3.4M. */
  compact?: boolean;
  /** The result's `unit`. */
  unit?: string;
  /** BCP 47 locale. Defaults to the browser's. */
  locale?: string;
}

let currencies: ReadonlySet<string> | undefined;

/** True for ISO 4217 codes the runtime knows. Intl accepts any three letters, so ask it. */
function isCurrencyCode(code: string | undefined): code is string {
  if (!code || !/^[A-Z]{3}$/.test(code)) return false;
  currencies ??= new Set(Intl.supportedValuesOf('currency'));
  return currencies.has(code);
}

/** Formats a scalar value for display. Strings are shown as they are. */
export function formatValue(
  value: number | string | null | undefined,
  options: FormatOptions = {},
): string {
  if (value === null || value === undefined) return '–';
  if (typeof value === 'string') return value;
  const { format = 'auto', decimals, compact, unit, locale } = options;
  const asCurrency = format === 'currency' || (format === 'auto' && isCurrencyCode(unit));
  const style = asCurrency ? 'currency' : format === 'percent' ? 'percent' : 'decimal';
  const formatter = new Intl.NumberFormat(locale, {
    style,
    ...(asCurrency && { currency: options.currency ?? (isCurrencyCode(unit) ? unit : 'USD') }),
    ...(compact && { notation: 'compact' }),
    ...(decimals !== undefined && {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }),
  });
  const text = formatter.format(value);
  // A unit that isn't a currency (kg, visits, ms) follows the number.
  return style === 'decimal' && unit ? `${text} ${unit}` : text;
}

export interface Change {
  /** `value - previous`. */
  difference: number;
  /** The difference as a share of the previous value, or `null` when that was zero. */
  ratio: number | null;
  direction: 'up' | 'down' | 'flat';
}

/** How a value changed from the previous one, when both are numbers. */
export function changeFrom(value: unknown, previous: unknown): Change | null {
  if (typeof value !== 'number' || typeof previous !== 'number') return null;
  if (!Number.isFinite(value) || !Number.isFinite(previous)) return null;
  const difference = value - previous;
  return {
    difference,
    ratio: previous === 0 ? null : difference / Math.abs(previous),
    direction: difference > 0 ? 'up' : difference < 0 ? 'down' : 'flat',
  };
}

/** A signed percentage such as +12.5% or −3%, for showing a change. */
export function formatRatio(ratio: number, locale?: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    signDisplay: 'exceptZero',
    maximumFractionDigits: 1,
  }).format(ratio);
}

/**
 * Formats a date for display. A date at midnight UTC is taken as a calendar day (what
 * `2026-01-01` parses to) and shown as that day everywhere; any other moment is shown with its
 * time in the viewer's time zone.
 */
export function formatDate(date: Date, locale?: string): string {
  const dateOnly =
    date.getUTCHours() + date.getUTCMinutes() + date.getUTCSeconds() + date.getUTCMilliseconds() ===
    0;
  return new Intl.DateTimeFormat(
    locale,
    dateOnly
      ? { dateStyle: 'medium', timeZone: 'UTC' }
      : { dateStyle: 'medium', timeStyle: 'short' },
  ).format(date);
}
