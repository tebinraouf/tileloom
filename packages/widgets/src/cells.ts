import type { CellValue, Column } from '@tileloom/react';
import { formatValue } from './format';

/** Text for table and list cells. */
export interface TableLabels {
  yes: string;
  no: string;
}

export const defaultTableLabels: TableLabels = {
  yes: 'Yes',
  no: 'No',
};

export interface CellFormat {
  decimals?: number | undefined;
  compact: boolean;
}

export function toDate(value: CellValue): Date | null {
  if (value === null || typeof value === 'boolean') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Formats one cell as text. Cells are never rendered as HTML. */
export function formatCell(
  value: CellValue | undefined,
  type: Column['type'],
  options: CellFormat,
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
