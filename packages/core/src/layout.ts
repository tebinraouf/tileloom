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

/**
 * The first free position for a widget of `size`, scanning rows top to bottom and each row left
 * to right. The width is clamped to the grid.
 */
export function findFreeSpot(
  items: readonly LayoutItem[],
  size: WidgetSize,
  cols: number = GRID_COLUMNS.lg,
): Omit<LayoutItem, 'i'> {
  const w = clampWidth(size.w, cols);
  const h = Math.max(1, Math.round(size.h));
  for (let y = 0; ; y++) {
    for (let x = 0; x + w <= cols; x++) {
      const candidate = { x, y, w, h };
      if (!items.some((item) => overlaps(candidate, item))) return candidate;
    }
  }
}

/**
 * Builds a layout for a narrower grid from the `lg` layout: x and width scale with the column
 * count, items keep their reading order (top to bottom, left to right) and each one moves up as
 * far as it can without overlapping the ones placed before it.
 */
export function deriveLayout(lg: readonly LayoutItem[], cols: number): LayoutItem[] {
  const ratio = cols / GRID_COLUMNS.lg;
  const ordered = [...lg].sort((a, b) => a.y - b.y || a.x - b.x);
  const placed: LayoutItem[] = [];
  for (const item of ordered) {
    const w = clampWidth(item.w * ratio, cols);
    const x = Math.min(Math.round(item.x * ratio), cols - w);
    const next = { i: item.i, x, y: 0, w, h: item.h };
    while (placed.some((other) => overlaps(next, other))) next.y++;
    placed.push(next);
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
