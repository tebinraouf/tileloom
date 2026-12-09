import { useMemo, useRef } from 'react';
import * as z from 'zod';
import {
  createSortedRowModel,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type SortFn,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ChevronsUpDown, Table2 } from 'lucide-react';
import {
  defineWidgetType,
  type CellValue,
  type Column,
  type TableResult,
  type WidgetProps,
} from '@tileloom/react';
import { formatValue } from './format';

export interface TableLabels {
  yes: string;
  no: string;
}

export const defaultTableLabels: TableLabels = {
  yes: 'Yes',
  no: 'No',
};

export const tableOptionsSchema = z.object({
  sortable: z.boolean().default(true).meta({ title: 'Sort by clicking a column header' }),
  decimals: z
    .int()
    .min(0)
    .max(6)
    .optional()
    .meta({ title: 'Decimal places', description: 'For number columns.' }),
  compact: z
    .boolean()
    .default(false)
    .meta({ title: 'Short numbers', description: 'Shows 1,200,000 as 1.2M.' }),
});

export type TableOptions = z.output<typeof tableOptionsSchema>;

type Row = TableResult['rows'][number];

/**
 * Tables longer than this render only the rows in view. Shorter ones render every row, so
 * browser search and screen readers see the whole table.
 */
export const VIRTUALIZE_AFTER = 100;
const ROW_HEIGHT = 33;

function toDate(value: CellValue): Date | null {
  if (value === null || typeof value === 'boolean') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Formats one cell as text. Cells are never rendered as HTML. */
export function formatCell(
  value: CellValue | undefined,
  type: Column['type'],
  options: TableOptions,
  labels: TableLabels,
  locale?: string,
): string {
  if (value === null || value === undefined) return '–';
  switch (type) {
    case 'number':
      return typeof value === 'number'
        ? formatValue(value, {
            format: 'number',
            compact: options.compact,
            ...(options.decimals !== undefined && { decimals: options.decimals }),
            ...(locale !== undefined && { locale }),
          })
        : String(value);
    case 'boolean':
      return typeof value === 'boolean' ? (value ? labels.yes : labels.no) : String(value);
    case 'date': {
      const date = toDate(value);
      if (!date) return String(value);
      const hasTime = date.getHours() + date.getMinutes() + date.getSeconds() > 0;
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        ...(hasTime && { timeStyle: 'short' }),
      }).format(date);
    }
    default:
      return String(value);
  }
}

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
});

type Features = typeof features;

/** Sort key for a cell: numbers and dates by value, everything else as text. */
function sortKey(value: unknown, type: Column['type']): number | string {
  if (type === 'date') return toDate(value as CellValue)?.getTime() ?? 0;
  if (type === 'number' || type === 'boolean') return Number(value);
  return String(value);
}

function sortFnFor(type: Column['type'], locale: string | undefined): SortFn<Features, Row> {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  return (a, b, id) => {
    const x = sortKey(a.getValue(id), type);
    const y = sortKey(b.getValue(id), type);
    return typeof x === 'string' || typeof y === 'string'
      ? collator.compare(String(x), String(y))
      : x - y;
  };
}

export function columnsOf(
  result: TableResult,
  options: TableOptions,
  labels: TableLabels,
  locale?: string,
): ColumnDef<Features, Row>[] {
  return result.columns.map((column, index) => ({
    // Keys from a data source can hold dots, which TanStack reads as nested paths.
    id: `c${index}`,
    // Missing values become `undefined` so they sort last in both directions.
    accessorFn: (row: Row) => row[column.key] ?? undefined,
    header: column.label ?? column.key,
    cell: (info) => formatCell(info.getValue() as CellValue, column.type, options, labels, locale),
    sortFn: sortFnFor(column.type, locale),
    sortUndefined: 'last',
    // Text sorts A to Z first; numbers and dates largest first, which is usually wanted.
    sortDescFirst: column.type !== 'string',
  }));
}

function TableView({
  result,
  options,
  labels,
  locale,
}: {
  result: TableResult;
  options: TableOptions;
  labels: TableLabels;
  locale: string | undefined;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const columns = useMemo(
    () => columnsOf(result, options, labels, locale),
    [result, options, labels, locale],
  );
  const table = useTable({
    key: 'tileloom-table',
    features,
    columns,
    data: result.rows,
    enableSorting: options.sortable,
    enableMultiSort: false,
  });
  const rows = table.getRowModel().rows;
  const virtual = rows.length > VIRTUALIZE_AFTER;
  // TanStack Virtual returns functions that React Compiler can't memoize safely. tileloom
  // doesn't ship compiler output, so the warning only says this component isn't optimized.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
    enabled: virtual,
  });
  const items = virtual
    ? virtualizer.getVirtualItems()
    : rows.map((_, index) => ({ index, start: 0, end: 0 }));
  const padTop = virtual ? (items[0]?.start ?? 0) : 0;
  const padBottom = virtual ? virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0) : 0;
  const width = result.columns.length;

  return (
    <div ref={scroller} className="tl:h-full tl:overflow-auto">
      <table
        className="tl:w-full tl:border-collapse tl:text-sm"
        {...(virtual && { 'aria-rowcount': rows.length + 1 })}
      >
        {/* The sticky header needs an opaque background. The card color is transparent unless
            the app sets one, so it's painted over the always-opaque popover color. */}
        <thead className="tl:sticky tl:top-0 tl:bg-popover tl:bg-linear-to-b tl:from-card tl:to-card">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id} aria-rowindex={virtual ? 1 : undefined}>
              {group.headers.map((header, index) => {
                const label = String(header.column.columnDef.header);
                const sorted = header.column.getIsSorted();
                const numeric = result.columns[index]?.type === 'number';
                const align = numeric ? 'tl:text-right' : 'tl:text-left';
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={
                      sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined
                    }
                    className={`tl:border-b tl:border-border tl:px-2 tl:py-1.5 tl:font-medium tl:whitespace-nowrap tl:text-muted-foreground ${align}`}
                  >
                    {/* The button is named by the column; `aria-sort` on the header says the
                        order, as in the WAI-ARIA sortable table pattern. */}
                    {header.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className={`tl:inline-flex tl:items-center tl:gap-1 tl:rounded-sm tl:hover:text-foreground tl:focus-visible:outline-2 tl:focus-visible:outline-ring ${numeric ? 'tl:flex-row-reverse' : ''}`}
                      >
                        {label}
                        {sorted === 'asc' ? (
                          <ArrowUp aria-hidden size={12} />
                        ) : sorted === 'desc' ? (
                          <ArrowDown aria-hidden size={12} />
                        ) : (
                          <ChevronsUpDown aria-hidden size={12} className="tl:opacity-50" />
                        )}
                      </button>
                    ) : (
                      label
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {padTop > 0 && (
            <tr aria-hidden style={{ height: padTop }}>
              <td colSpan={width} />
            </tr>
          )}
          {items.map(({ index }) => {
            const row = rows[index]!;
            return (
              <tr
                key={row.id}
                aria-rowindex={virtual ? index + 2 : undefined}
                className="tl:border-b tl:border-border tl:last:border-b-0"
                style={virtual ? { height: ROW_HEIGHT } : undefined}
              >
                {row.getAllCells().map((cell, column) => (
                  <td
                    key={cell.id}
                    className={`tl:px-2 tl:py-1.5 tl:whitespace-nowrap ${
                      result.columns[column]?.type === 'number'
                        ? 'tl:text-right tl:tabular-nums'
                        : ''
                    }`}
                  >
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            );
          })}
          {padBottom > 0 && (
            <tr aria-hidden style={{ height: padBottom }}>
              <td colSpan={width} />
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function TableWidget({
  data,
  options,
  labels,
  locale,
}: WidgetProps<TableOptions> & { labels: TableLabels; locale?: string }) {
  const result = data.rows?.find((item) => item.shape === 'table')?.data;
  if (!result) return null;
  return <TableView result={result} options={options} labels={labels} locale={locale} />;
}

export interface TableWidgetConfig {
  labels?: Partial<TableLabels>;
  /** BCP 47 locale for numbers, dates and sorting. Defaults to the browser's. */
  locale?: string;
}

/** Builds the table widget type, with your own text and locale. */
export function createTableWidget({ labels, locale }: TableWidgetConfig = {}) {
  const allLabels = { ...defaultTableLabels, ...labels };
  return defineWidgetType({
    type: 'table',
    name: 'Table',
    description: 'Rows and columns, sortable, and fast with thousands of rows.',
    icon: <Table2 aria-hidden size={16} />,
    inputs: {
      rows: { label: 'Rows', shapes: ['table'], max: 1 },
    },
    optionsSchema: tableOptionsSchema,
    defaultSize: { w: 6, h: 6 },
    minSize: { w: 3, h: 3 },
    component: (props: WidgetProps<TableOptions>) => (
      <TableWidget {...props} labels={allLabels} {...(locale !== undefined && { locale })} />
    ),
  });
}

/** The table with English text and the browser's locale. */
export const table = createTableWidget();
