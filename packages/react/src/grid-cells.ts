import type { CSSProperties } from 'react';
import { verticalCompactor } from 'react-grid-layout';
import { BREAKPOINTS, type LayoutItem } from '@tileloom/core';

/**
 * react-grid-layout's default breakpoint widths, in pixels: a breakpoint applies above its
 * width. The container queries in tileloom.css repeat them.
 */
export const BREAKPOINT_WIDTHS = { lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 };

/**
 * A breakpoint's layout as react-grid-layout will draw it: every tile inside the columns, then
 * packed upward. The grid is given this, and so is the CSS that places the tiles before the
 * dashboard has measured its width, so nothing moves when one hands over to the other.
 */
export function placeLayout(items: readonly LayoutItem[], cols: number): LayoutItem[] {
  return verticalCompactor.compact(
    items.map((item) => {
      const w = Math.min(item.w, cols);
      return { ...item, w, x: Math.min(item.x, cols - w) };
    }),
    cols,
  ) as LayoutItem[];
}

/**
 * A tile's cell at each breakpoint, as the custom properties `.tl-grid` reads: `--lg` is its
 * rows as `row / span rows`, `--lg-x` its first column counted from 0 and `--lg-w` how many
 * columns it spans, and so on for each breakpoint. Only numbers go in.
 */
export function gridCells(
  layouts: Readonly<Record<string, readonly LayoutItem[]>>,
  id: string,
): CSSProperties {
  const cells: Record<string, string | number> = {};
  for (const bp of BREAKPOINTS) {
    const item = layouts[bp]?.find((entry) => entry.i === id);
    if (item) {
      cells[`--${bp}`] = `${item.y + 1}/span ${item.h}`;
      cells[`--${bp}-x`] = item.x;
      cells[`--${bp}-w`] = item.w;
    }
  }
  return cells;
}
