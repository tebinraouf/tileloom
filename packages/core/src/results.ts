import * as z from 'zod/mini';

/**
 * The three shapes a data source can return. Widgets declare which shapes each of their input
 * slots accepts, and the wizard only offers data sources whose shape matches.
 */
export type ResultShape = 'scalar' | 'series' | 'table';

export const RESULT_SHAPES: readonly ResultShape[] = ['scalar', 'series', 'table'];

/** A single value, such as a KPI. `null` means "no data", which widgets show as empty. */
export interface ScalarResult {
  value: number | string | null;
  label?: string;
  unit?: string;
  /** The comparison value (for example last period). Widgets derive change and percent from it. */
  previous?: number | null;
}

export type ColumnType = 'string' | 'number' | 'date' | 'boolean';

export interface Column {
  key: string;
  label?: string;
  type: ColumnType;
}

/** Dates may be `Date` objects, ISO 8601 strings or epoch milliseconds. */
export type DateValue = Date | string | number;

export type CellValue = string | number | boolean | Date | null;

export interface TableResult {
  columns: Column[];
  rows: Record<string, CellValue>[];
}

export type XValue = number | string | Date;

export interface Series {
  key: string;
  label?: string;
  /** `[x, y]` pairs. A `null` y is a gap in the line. */
  points: [x: XValue, y: number | null][];
}

export interface SeriesResult {
  x: {
    type: 'number' | 'date' | 'string';
    label?: string;
  };
  series: Series[];
}

export interface ResultByShape {
  scalar: ScalarResult;
  series: SeriesResult;
  table: TableResult;
}

/** A result tagged with its shape, as widgets receive it. */
export type ShapedResult = {
  [S in ResultShape]: { shape: S; data: ResultByShape[S] };
}[ResultShape];

const dateValue = z.union([z.date(), z.string(), z.number()]);

const scalarSchema = z.object({
  value: z.nullable(z.union([z.number(), z.string()])),
  label: z.optional(z.string()),
  unit: z.optional(z.string()),
  previous: z.optional(z.nullable(z.number())),
});

const columnSchema = z.object({
  key: z.string().check(z.minLength(1)),
  label: z.optional(z.string()),
  type: z.enum(['string', 'number', 'date', 'boolean']),
});

const tableSchema = z.object({
  columns: z.array(columnSchema),
  rows: z.array(
    z.record(z.string(), z.nullable(z.union([z.string(), z.number(), z.boolean(), z.date()]))),
  ),
});

const seriesSchema = z.object({
  x: z.object({
    type: z.enum(['number', 'date', 'string']),
    label: z.optional(z.string()),
  }),
  series: z.array(
    z.object({
      key: z.string().check(z.minLength(1)),
      label: z.optional(z.string()),
      points: z.array(
        z.tuple([z.union([z.number(), z.string(), z.date()]), z.nullable(z.number())]),
      ),
    }),
  ),
});

// validateResult checks table structure with this looser schema, then checks each cell itself,
// so a bad cell gets a specific message and every bad cell is reported, not just the first.
const tableStructureSchema = z.object({
  columns: z.array(columnSchema),
  rows: z.array(z.record(z.string(), z.unknown())),
});

/** Structural schemas for each shape. `validateResult` adds the checks a schema can't express. */
export const resultSchemas = {
  scalar: scalarSchema,
  series: seriesSchema,
  table: tableSchema,
} as const;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; issues: string[] };

function isValidDate(value: unknown): boolean {
  const parsed = dateValue.safeParse(value);
  if (!parsed.success) return false;
  const date = parsed.data instanceof Date ? parsed.data : new Date(parsed.data);
  return !Number.isNaN(date.getTime());
}

function matchesType(type: ColumnType | 'number' | 'date' | 'string', value: unknown): boolean {
  switch (type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && !Number.isNaN(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'date':
      return isValidDate(value);
  }
}

function describe(value: unknown): string {
  if (typeof value === 'number' && Number.isNaN(value)) return 'NaN';
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  return JSON.stringify(value) ?? String(value);
}

function formatPath(path: readonly PropertyKey[]): string {
  return path.map((part) => (typeof part === 'number' ? `[${part}]` : `.${String(part)}`)).join('');
}

function duplicates(keys: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const key of keys) (seen.has(key) ? dupes : seen).add(key);
  return [...dupes];
}

function tableIssues(table: TableResult): string[] {
  const issues = duplicates(table.columns.map((c) => c.key)).map(
    (key) => `columns: duplicate key "${key}"`,
  );
  table.rows.forEach((row, index) => {
    for (const column of table.columns) {
      const value = row[column.key];
      if (value === null || value === undefined) continue;
      if (!matchesType(column.type, value)) {
        issues.push(
          `rows[${index}].${column.key}: expected ${column.type}, got ${describe(value)}`,
        );
      }
    }
  });
  return issues;
}

function seriesIssues(result: SeriesResult): string[] {
  const issues = duplicates(result.series.map((s) => s.key)).map(
    (key) => `series: duplicate key "${key}"`,
  );
  result.series.forEach((series, s) => {
    series.points.forEach(([x], p) => {
      if (!matchesType(result.x.type, x)) {
        issues.push(`series[${s}].points[${p}][0]: expected ${result.x.type}, got ${describe(x)}`);
      }
    });
  });
  return issues;
}

/**
 * Checks that a data source returned what it declared. Checks the structure, then that every
 * table cell matches its column type, every x value matches the x axis type, and keys are unique.
 * This walks every row, so the React layer runs it in development builds only.
 */
export function validateResult<S extends ResultShape>(
  shape: S,
  data: unknown,
): ValidationResult<ResultByShape[S]> {
  const schema = (shape === 'table' ? tableStructureSchema : resultSchemas[shape]) as z.ZodMiniType;
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map(
        (issue) => `${formatPath(issue.path).replace(/^\./, '') || '(root)'}: ${issue.message}`,
      ),
    };
  }
  const value = parsed.data;
  const issues =
    shape === 'table'
      ? tableIssues(value as TableResult)
      : shape === 'series'
        ? seriesIssues(value as SeriesResult)
        : [];
  return issues.length > 0 ? { ok: false, issues } : { ok: true, value: value as ResultByShape[S] };
}

/**
 * Whether a result has nothing to show: a scalar whose value is `null`, a table with no rows,
 * or series with no non-null points. Widgets show an empty state instead of an empty chart.
 */
export function isEmptyResult(result: ShapedResult): boolean {
  switch (result.shape) {
    case 'scalar':
      return result.data.value === null;
    case 'table':
      return result.data.rows.length === 0;
    case 'series':
      return !result.data.series.some((series) => series.points.some(([, y]) => y !== null));
  }
}
