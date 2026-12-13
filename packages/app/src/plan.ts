/** A value a filter compares with: one value, a list of allowed values, or a range. */
export type Condition<V> = V | { in: readonly V[] } | { gte?: V; lte?: V };

/** Filters by field, all of which must hold. */
export type Where<Row> = { [K in keyof Row]?: Condition<Row[K]> };

/** A field to sort by, `-` first for descending: `'-amount'`. */
export type SortKey<Row> = `${'' | '-'}${Extract<keyof Row, string>}`;

/**
 * What a list asks an entity's source for (decisions 161 and 175). A source answers what it can
 * on the server; a list never asks for more rows than it shows.
 */
export interface QueryPlan<Row> {
  where?: Where<Row>;
  /** Text to look for in the entity's search fields. */
  search?: string;
  sort?: readonly SortKey<Row>[];
  offset?: number;
  limit?: number;
}

/** The parts of a plan a source can answer. */
export type PlanPart = 'where' | 'search' | 'sort' | 'page';

export interface Page<Row> {
  rows: Row[];
  /** How many rows match, before `offset` and `limit`. */
  total: number;
}

type Comparable = string | number | boolean | null | undefined;

function compare(a: Comparable, b: Comparable): number {
  if (a === b) return 0;
  // Missing values sort last in both directions, so they're handled by the caller.
  return (a as string | number) < (b as string | number) ? -1 : 1;
}

function matches(value: unknown, condition: unknown): boolean {
  if (condition !== null && typeof condition === 'object') {
    if ('in' in condition) return (condition.in as unknown[]).includes(value);
    const range = condition as { gte?: Comparable; lte?: Comparable };
    if (value === null || value === undefined) return false;
    if (range.gte !== undefined && compare(value as Comparable, range.gte) < 0) return false;
    if (range.lte !== undefined && compare(value as Comparable, range.lte) > 0) return false;
    return true;
  }
  return value === condition;
}

/**
 * Runs a plan over rows held in memory: filter, search, sort, then one page. For sources that
 * keep their data in memory, and for tests. A real database should answer the plan itself.
 */
export function runPlan<Row extends object>(
  rows: readonly Row[],
  plan: QueryPlan<Row>,
  searchFields: readonly (keyof Row)[] = [],
): Page<Row> {
  const where = Object.entries(plan.where ?? {}) as [keyof Row, unknown][];
  const needle = plan.search?.trim().toLowerCase();
  let result = rows.filter(
    (row) =>
      where.every(([field, condition]) => matches(row[field], condition)) &&
      (!needle ||
        searchFields.some((field) =>
          String(row[field] ?? '')
            .toLowerCase()
            .includes(needle),
        )),
  );
  const sort = (plan.sort ?? []).map((key) =>
    key.startsWith('-')
      ? { field: key.slice(1) as keyof Row, dir: -1 }
      : { field: key as keyof Row, dir: 1 },
  );
  if (sort.length > 0) {
    // Sorting a copy: `filter` already made one, so the caller's array is never reordered.
    result = result.sort((a, b) => {
      for (const { field, dir } of sort) {
        const x = a[field] as Comparable;
        const y = b[field] as Comparable;
        if (x === y) continue;
        if (x === null || x === undefined) return 1;
        if (y === null || y === undefined) return -1;
        return compare(x, y) * dir;
      }
      return 0;
    });
  }
  const offset = Math.max(0, plan.offset ?? 0);
  const end = plan.limit === undefined ? undefined : offset + Math.max(0, plan.limit);
  return { rows: result.slice(offset, end), total: result.length };
}
