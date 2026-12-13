import { describe, expect, it } from 'vitest';
import type { DashboardLayout, LayoutItem } from './dashboard';
import {
  addToLayout,
  deriveLayout,
  findFreeSpot,
  GRID_COLUMNS,
  layoutForBreakpoint,
  removeFromLayout,
} from './layout';

const item = (i: string, x: number, y: number, w: number, h: number): LayoutItem => ({
  i,
  x,
  y,
  w,
  h,
});

function hasOverlap(items: LayoutItem[]): boolean {
  return items.some((a, n) =>
    items
      .slice(n + 1)
      .some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h),
  );
}

describe('findFreeSpot', () => {
  it('uses the top-left corner of an empty grid', () => {
    expect(findFreeSpot([], { w: 4, h: 3 })).toEqual({ x: 0, y: 0, w: 4, h: 3 });
  });

  it('fills a gap in the first row before starting a new one', () => {
    const items = [item('a', 0, 0, 4, 2), item('b', 8, 0, 4, 2)];
    expect(findFreeSpot(items, { w: 4, h: 2 })).toEqual({ x: 4, y: 0, w: 4, h: 2 });
  });

  it('goes below when the row is full', () => {
    const items = [item('a', 0, 0, 6, 2), item('b', 6, 0, 6, 4)];
    expect(findFreeSpot(items, { w: 6, h: 2 })).toEqual({ x: 0, y: 2, w: 6, h: 2 });
  });

  it('starts scanning at the given row', () => {
    expect(findFreeSpot([], { w: 2, h: 2 }, 12, 3)).toEqual({ x: 0, y: 3, w: 2, h: 2 });
  });

  it('clamps the size to the grid', () => {
    expect(findFreeSpot([], { w: 20, h: 0 }, 6)).toEqual({ x: 0, y: 0, w: 6, h: 1 });
  });
});

describe('deriveLayout', () => {
  it('scales positions and widths to fewer columns', () => {
    const lg = [item('a', 0, 0, 6, 2), item('b', 6, 0, 6, 2)];
    expect(deriveLayout(lg, 6)).toEqual([item('a', 0, 0, 3, 2), item('b', 3, 0, 3, 2)]);
  });

  it('stacks tiles full width on the narrowest grid, in reading order', () => {
    const lg = [item('b', 4, 0, 4, 3), item('a', 0, 0, 4, 2), item('c', 8, 0, 4, 2)];
    expect(deriveLayout(lg, GRID_COLUMNS.xxs)).toEqual([
      item('a', 0, 0, 2, 2),
      item('b', 0, 2, 2, 3),
      item('c', 0, 5, 2, 2),
    ]);
  });

  it('keeps tiles at least two columns wide', () => {
    const lg = [item('a', 0, 0, 3, 2), item('b', 3, 0, 3, 2), item('c', 6, 0, 3, 2)];
    expect(deriveLayout(lg, GRID_COLUMNS.xs)).toEqual([
      item('a', 0, 0, 2, 2),
      item('b', 2, 0, 2, 2),
      item('c', 0, 2, 2, 2),
    ]);
  });

  it('keeps the shape of a typical lg layout on the md grid', () => {
    const lg = [
      item('revenue', 0, 0, 3, 2),
      item('orders', 3, 0, 3, 2),
      item('trend', 6, 0, 6, 4),
      item('top', 0, 2, 6, 4),
      item('map', 6, 4, 3, 2),
      item('notes', 9, 4, 3, 2),
    ];
    expect(deriveLayout(lg, GRID_COLUMNS.md)).toEqual([
      item('revenue', 0, 0, 3, 2),
      item('orders', 3, 0, 2, 2),
      item('trend', 5, 0, 5, 4),
      item('top', 0, 2, 5, 4),
      item('map', 5, 4, 3, 2),
      item('notes', 8, 4, 2, 2),
    ]);
  });

  // Rounding each width down left the last md column empty (decision 21).
  it('fills a full lg row out to the last column of the md grid', () => {
    const tryIt = [item('a', 0, 0, 4, 3), item('b', 4, 0, 8, 3)];
    expect(deriveLayout(tryIt, GRID_COLUMNS.md)).toEqual([
      item('a', 0, 0, 3, 3),
      item('b', 3, 0, 7, 3),
    ]);
    const thirds = [item('a', 0, 0, 4, 2), item('b', 4, 0, 4, 2), item('c', 8, 0, 4, 2)];
    expect(deriveLayout(thirds, GRID_COLUMNS.md)).toEqual([
      item('a', 0, 0, 3, 2),
      item('b', 3, 0, 4, 2),
      item('c', 7, 0, 3, 2),
    ]);
  });

  it('still rounds widths down on grids under six columns', () => {
    // 8 of 12 columns is 2.67 of 4: two columns, not three.
    const lg = [item('a', 0, 0, 8, 2), item('b', 8, 0, 4, 2)];
    expect(deriveLayout(lg, GRID_COLUMNS.xs)).toEqual([
      item('a', 0, 0, 2, 2),
      item('b', 2, 0, 2, 2),
    ]);
  });

  it('never produces overlaps or items outside the grid', () => {
    const lg = [
      item('a', 0, 0, 3, 2),
      item('b', 3, 0, 5, 4),
      item('c', 8, 0, 4, 2),
      item('d', 0, 2, 12, 3),
      item('e', 9, 5, 3, 1),
    ];
    for (const cols of Object.values(GRID_COLUMNS)) {
      const derived = deriveLayout(lg, cols);
      expect(hasOverlap(derived)).toBe(false);
      for (const d of derived) {
        expect(d.w).toBeGreaterThanOrEqual(1);
        expect(d.x + d.w).toBeLessThanOrEqual(cols);
      }
    }
  });

  it('does not change the lg layout it reads', () => {
    const lg = [item('b', 6, 0, 6, 2), item('a', 0, 0, 6, 2)];
    deriveLayout(lg, 4);
    expect(lg.map((d) => d.i)).toEqual(['b', 'a']);
  });
});

describe('layoutForBreakpoint', () => {
  const layout: DashboardLayout = {
    lg: [item('a', 0, 0, 12, 2)],
    sm: [item('a', 0, 5, 6, 2)],
  };

  it('returns lg as stored', () => {
    expect(layoutForBreakpoint(layout, 'lg')).toBe(layout.lg);
  });

  it('prefers a stored override', () => {
    expect(layoutForBreakpoint(layout, 'sm')).toBe(layout.sm);
  });

  it('derives a breakpoint that was never edited', () => {
    expect(layoutForBreakpoint(layout, 'xs')).toEqual([item('a', 0, 0, 4, 2)]);
  });
});

describe('addToLayout and removeFromLayout', () => {
  const layout: DashboardLayout = {
    lg: [item('a', 0, 0, 6, 2)],
    xs: [item('a', 0, 0, 4, 2)],
  };

  it('adds the widget to every stored breakpoint without touching the input', () => {
    const next = addToLayout(layout, 'b', { w: 6, h: 3 });
    expect(next.lg).toEqual([item('a', 0, 0, 6, 2), item('b', 6, 0, 6, 3)]);
    expect(next.xs).toEqual([item('a', 0, 0, 4, 2), item('b', 0, 2, 4, 3)]);
    expect(next.md).toBeUndefined();
    expect(layout.lg).toHaveLength(1);
  });

  it('uses the default size when none is given', () => {
    expect(addToLayout({ lg: [] }, 'b').lg).toEqual([item('b', 0, 0, 4, 4)]);
  });

  it('removes the widget from every stored breakpoint', () => {
    const next = removeFromLayout(layout, 'a');
    expect(next).toEqual({ lg: [], xs: [] });
    expect(layout.lg).toHaveLength(1);
  });
});
