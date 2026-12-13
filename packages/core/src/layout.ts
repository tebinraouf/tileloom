import { BREAKPOINTS, type Breakpoint, type DashboardLayout, type LayoutItem } from './dashboard';
import type { WidgetSize } from './widget-types';

/** Grid columns per breakpoint (react-grid-layout's defaults). */
export const GRID_COLUMNS: Readonly<Record<Breakpoint, number>> = Object.freeze({
  lg: 12,
  md: 10,
  sm: 6,
  xs: 4,
  xxs: 2,
});

/** Size used for a new widget whose type doesn't declare `defaultSize`. */
export const DEFAULT_WIDGET_SIZE: Readonly<WidgetSize> = Object.freeze({ w: 4, h: 4 });

function overlaps(a: Omit<LayoutItem, 'i'>, b: Omit<LayoutItem, 'i'>): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function clampWidth(w: number, cols: number): number {
  return Math.min(Math.max(1, Math.round(w)), cols);
}

/** The leftmost spot for a `w` by `h` tile on row `y` that no placed tile covers, if any. */
function rowSpot(
  placed: readonly LayoutItem[],
  w: number,
  h: number,
  y: number,
  cols: number,
): Omit<LayoutItem, 'i'> | undefined {
  for (let x = 0; x + w <= cols; x++) {
    const candidate = { x, y, w, h };
    if (!placed.some((other) => overlaps(candidate, other))) return candidate;
  }
  return undefined;
}

/**
 * The first free position for a widget of `size`, scanning rows top to bottom (from `fromRow`)
 * and each row left to right. The width is clamped to the grid.
 */
export function findFreeSpot(
  items: readonly LayoutItem[],
  size: WidgetSize,
  cols: number = GRID_COLUMNS.lg,
  fromRow = 0,
): Omit<LayoutItem, 'i'> {
  const w = clampWidth(size.w, cols);
  const h = Math.max(1, Math.round(size.h));
  for (let y = Math.max(0, fromRow); ; y++) {
    const spot = rowSpot(items, w, h, y, cols);
    if (spot) return spot;
  }
}

/** The narrowest a tile gets in a derived layout, in columns (or the whole grid if smaller). */
export const MIN_DERIVED_WIDTH = 2;

/** From this many columns up, derived layouts keep tiles near their `lg` column. */
const KEEP_COLUMNS_FROM = 6;

/**
 * Builds a layout for a narrower grid from the `lg` layout. Widths scale down with the column
 * count, but never below `MIN_DERIVED_WIDTH` columns, so tiles on small screens stay readable.
 * On grids of 6 or more columns both edges of a tile are scaled and rounded, so a row that fills
 * the `lg` grid fills the narrower one too; on narrower grids the width is rounded down.
 * Tiles are then placed in reading order (top to bottom, left to right), each at or below the
 * row of the tile before it. On grids of 6 or more columns a tile first tries its scaled `lg`
 * column, which keeps the layout's shape; on narrower grids tiles simply flow into the first
 * free spot. The result never overlaps.
 */
export function deriveLayout(lg: readonly LayoutItem[], cols: number): LayoutItem[] {
  const ratio = cols / GRID_COLUMNS.lg;
  const minWidth = Math.min(MIN_DERIVED_WIDTH, cols);
  const ordered = [...lg].sort((a, b) => a.y - b.y || a.x - b.x);
  const placed: LayoutItem[] = [];
  let fromRow = 0;
  for (const item of ordered) {
    let x = Math.round(item.x * ratio);
    // Rounding both edges keeps tiles that touch in `lg` touching, out to the last column.
    const w = Math.min(
      cols,
      Math.max(
        minWidth,
        cols < KEEP_COLUMNS_FROM
          ? Math.floor(item.w * ratio)
          : Math.round((item.x + item.w) * ratio) - x,
      ),
    );
    const h = Math.max(1, item.h);
    let spot: Omit<LayoutItem, 'i'> | undefined;
    if (cols >= KEEP_COLUMNS_FROM) {
      x = Math.min(x, cols - w);
      for (let y = fromRow; !spot; y++) {
        const preferred = { x, y, w, h };
        const taken = placed.some((other) => overlaps(preferred, other));
        // If the scaled column is taken, use the first free spot on this row before moving down.
        spot = taken ? rowSpot(placed, w, h, y, cols) : preferred;
      }
    } else {
      spot = findFreeSpot(placed, { w, h }, cols, fromRow);
    }
    placed.push({ i: item.i, ...spot });
    fromRow = spot.y;
  }
  return placed;
}

/** The layout to render at `breakpoint`: the stored one if someone edited at that size, else derived from `lg`. */
export function layoutForBreakpoint(layout: DashboardLayout, breakpoint: Breakpoint): LayoutItem[] {
  if (breakpoint === 'lg') return layout.lg;
  return layout[breakpoint] ?? deriveLayout(layout.lg, GRID_COLUMNS[breakpoint]);
}

/**
 * Adds a widget to every stored breakpoint, each time in the first free spot. Derived
 * breakpoints pick it up from `lg` automatically.
 */
export function addToLayout(
  layout: DashboardLayout,
  id: string,
  size: WidgetSize = DEFAULT_WIDGET_SIZE,
): DashboardLayout {
  const next: DashboardLayout = { ...layout };
  for (const breakpoint of BREAKPOINTS) {
    const items = layout[breakpoint];
    if (!items) continue;
    const spot = findFreeSpot(items, size, GRID_COLUMNS[breakpoint]);
    next[breakpoint] = [...items, { i: id, ...spot }];
  }
  return next;
}

/** Removes a widget from every stored breakpoint. */
export function removeFromLayout(layout: DashboardLayout, id: string): DashboardLayout {
  const next: DashboardLayout = { ...layout };
  for (const breakpoint of BREAKPOINTS) {
    const items = layout[breakpoint];
    if (items) next[breakpoint] = items.filter((item) => item.i !== id);
  }
  return next;
}
