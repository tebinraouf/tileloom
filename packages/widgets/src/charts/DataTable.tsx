import { useState } from 'react';

export interface DataTableProps {
  caption: string;
  columns: readonly string[];
  rows: readonly (readonly string[])[];
  /** Rows beyond this are left out and the caption says so. */
  limit: number;
  moreRows: (shown: number, total: number) => string;
}

/**
 * The chart's numbers as a table, visible only to screen readers. The canvas or SVG of a
 * chart says little to assistive technology; a table can be read cell by cell.
 */
export function DataTable({ caption, columns, rows, limit, moreRows }: DataTableProps) {
  const shown = rows.slice(0, limit);
  return (
    <table className="tl:sr-only">
      <caption>
        {caption}
        {rows.length > limit && ` (${moreRows(limit, rows.length)})`}
      </caption>
      <thead>
        <tr>
          {columns.map((column, index) => (
            <th key={index} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {shown.map((row, index) => (
          <tr key={index}>
            {row.map((cell, column) =>
              column === 0 ? (
                <th key={column} scope="row">
                  {cell}
                </th>
              ) : (
                <td key={column}>{cell}</td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Returns the previous array while its items are the same objects, so memos stay valid. */
export function useStable<T>(items: readonly T[]): readonly T[] {
  const [stable, setStable] = useState(items);
  const same =
    stable.length === items.length && stable.every((item, index) => item === items[index]);
  if (!same) {
    // Storing it during render, as React's docs show for values derived from earlier renders.
    setStable(items);
    return items;
  }
  return stable;
}
