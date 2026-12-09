import { useMemo, useRef } from 'react';
import * as z from 'zod';
import { List as ListIcon } from 'lucide-react';
import { defineWidgetType, type Column, type TableResult, type WidgetProps } from '@tileloom/react';
import { defaultTableLabels, formatCell, type TableLabels } from './cells';
import { useVirtualWindow } from './virtual-window';

export type ListLabels = TableLabels;
export const defaultListLabels = defaultTableLabels;

const columnKey = (title: string, description: string) =>
  z.string().optional().meta({ title, description });

export const listOptionsSchema = z.object({
  primary: columnKey('Main text', 'Column key. Defaults to the first text column.'),
  secondary: columnKey('Second line', 'Column key. Defaults to the next text or date column.'),
  value: columnKey('Value', 'Column key, shown on the right. Defaults to the first number column.'),
  decimals: z
    .int()
    .min(0)
    .max(6)
    .optional()
    .meta({ title: 'Decimal places', description: 'For the value.' }),
  compact: z
    .boolean()
    .default(false)
    .meta({ title: 'Short numbers', description: 'Shows 1,200,000 as 1.2M.' }),
});

export type ListOptions = z.output<typeof listOptionsSchema>;

export interface ListParts {
  primary: Column | undefined;
  secondary: Column | undefined;
  value: Column | undefined;
}

/**
 * Picks the columns to show. A key set in the options wins; a key that isn't in the result
 * leaves that part empty rather than guessing another column.
 */
export function listParts(columns: readonly Column[], options: ListOptions): ListParts {
  const byKey = (key: string) => columns.find((column) => column.key === key);
  const isText = (column: Column) => column.type === 'string';
  const primary =
    options.primary !== undefined
      ? byKey(options.primary)
      : (columns.find(isText) ?? columns.find((column) => column.type !== 'number'));
  const secondary =
    options.secondary !== undefined
      ? byKey(options.secondary)
      : columns.find(
          (column) => column !== primary && (column.type === 'string' || column.type === 'date'),
        );
  const value =
    options.value !== undefined
      ? byKey(options.value)
      : columns.find((column) => column !== primary && column.type === 'number');
  return { primary, secondary, value };
}

const ONE_LINE = 36;
const TWO_LINES = 52;

function ListView({
  result,
  options,
  labels,
  locale,
}: {
  result: TableResult;
  options: ListOptions;
  labels: ListLabels;
  locale: string | undefined;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const parts = useMemo(() => listParts(result.columns, options), [result.columns, options]);
  const height = parts.secondary ? TWO_LINES : ONE_LINE;
  const { virtual, indexes, padTop, padBottom } = useVirtualWindow(
    result.rows.length,
    scroller,
    height,
  );
  const show = (column: Column | undefined, row: TableResult['rows'][number]) =>
    column ? formatCell(row[column.key], column.type, options, labels, locale) : '';

  return (
    <div ref={scroller} className="tl:h-full tl:overflow-auto">
      <ul
        role="list"
        className="tl:m-0 tl:list-none tl:p-0 tl:text-sm"
        style={virtual ? { paddingTop: padTop, paddingBottom: padBottom } : undefined}
      >
        {indexes.map((index) => {
          const row = result.rows[index]!;
          return (
            <li
              key={index}
              {...(virtual && { 'aria-setsize': result.rows.length, 'aria-posinset': index + 1 })}
              className="tl:flex tl:items-center tl:gap-3 tl:border-b tl:border-border tl:px-1 tl:last:border-b-0"
              style={{ height }}
            >
              <div className="tl:min-w-0 tl:flex-1">
                <div className="tl:truncate tl:font-medium">{show(parts.primary, row)}</div>
                {parts.secondary && (
                  <div className="tl:truncate tl:text-xs tl:text-muted-foreground">
                    {show(parts.secondary, row)}
                  </div>
                )}
              </div>
              {parts.value && (
                <div className="tl:shrink-0 tl:tabular-nums">{show(parts.value, row)}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ListWidget({
  data,
  options,
  labels,
  locale,
}: WidgetProps<ListOptions> & { labels: ListLabels; locale?: string }) {
  const result = data.items?.find((item) => item.shape === 'table')?.data;
  if (!result) return null;
  return <ListView result={result} options={options} labels={labels} locale={locale} />;
}

export interface ListWidgetConfig {
  labels?: Partial<ListLabels>;
  /** BCP 47 locale for numbers and dates. Defaults to the browser's. */
  locale?: string;
}

/** Builds the list widget type, with your own text and locale. */
export function createListWidget({ labels, locale }: ListWidgetConfig = {}) {
  const allLabels = { ...defaultListLabels, ...labels };
  return defineWidgetType({
    type: 'list',
    name: 'List',
    description: 'One line per row, with an optional second line and a value on the right.',
    icon: <ListIcon aria-hidden size={16} />,
    inputs: {
      items: { label: 'Items', shapes: ['table'], max: 1 },
    },
    optionsSchema: listOptionsSchema,
    defaultSize: { w: 4, h: 6 },
    minSize: { w: 2, h: 3 },
    component: (props: WidgetProps<ListOptions>) => (
      <ListWidget {...props} labels={allLabels} {...(locale !== undefined && { locale })} />
    ),
  });
}

/** The list with English text and the browser's locale. */
export const list = createListWidget();
