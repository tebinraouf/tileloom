import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BREAKPOINTS, GRID_COLUMNS, loadDashboard, type LayoutItem } from '@tileloom/core';
import { BREAKPOINT_WIDTHS, gridCells, placeLayout } from './grid-cells';

describe('placeLayout', () => {
  it('packs tiles upward, as react-grid-layout does when it draws them', () => {
    expect(
      placeLayout(
        [
          { i: 'a', x: 0, y: 3, w: 4, h: 2 },
          { i: 'b', x: 4, y: 0, w: 4, h: 2 },
          { i: 'c', x: 0, y: 9, w: 4, h: 1 },
        ],
        12,
      ),
    ).toMatchObject([
      { i: 'a', x: 0, y: 0, w: 4, h: 2 },
      { i: 'b', x: 4, y: 0, w: 4, h: 2 },
      { i: 'c', x: 0, y: 2, w: 4, h: 1 },
    ]);
  });

  it('moves overlapping tiles apart', () => {
    expect(
      placeLayout(
        [
          { i: 'a', x: 0, y: 0, w: 4, h: 2 },
          { i: 'b', x: 2, y: 0, w: 4, h: 2 },
        ],
        12,
      ),
    ).toMatchObject([
      { i: 'a', x: 0, y: 0 },
      { i: 'b', x: 2, y: 2 },
    ]);
  });

  it('brings a tile that sticks out of the grid back inside it', () => {
    expect(
      placeLayout(
        [
          { i: 'far', x: 10, y: 0, w: 4, h: 1 },
          { i: 'wide', x: 3, y: 1, w: 40, h: 1 },
        ],
        12,
      ),
    ).toMatchObject([
      { i: 'far', x: 8, y: 0, w: 4 },
      { i: 'wide', x: 0, y: 1, w: 12 },
    ]);
  });

  it('leaves the saved layout as it was', () => {
    const saved = Object.freeze([Object.freeze({ i: 'a', x: 0, y: 5, w: 4, h: 2 })]);
    expect(placeLayout(saved, 12)[0]).toMatchObject({ y: 0 });
    expect(saved[0]!.y).toBe(5);
  });
});

describe('gridCells', () => {
  it("gives a tile's rows, first column and width in columns at each breakpoint", () => {
    expect(
      gridCells(
        {
          lg: [
            { i: 'a', x: 0, y: 0, w: 4, h: 2 },
            { i: 'b', x: 4, y: 2, w: 8, h: 3 },
          ],
          xxs: [{ i: 'b', x: 0, y: 6, w: 2, h: 3 }],
        },
        'b',
      ),
    ).toEqual({
      '--lg': '3/span 3',
      '--lg-x': 4,
      '--lg-w': 8,
      '--xxs': '7/span 3',
      '--xxs-x': 0,
      '--xxs-w': 2,
    });
  });

  it('leaves out a breakpoint that has no spot for the tile', () => {
    expect(gridCells({ lg: [{ i: 'a', x: 0, y: 0, w: 1, h: 1 }] }, 'gone')).toEqual({});
  });
});

it('names a breakpoint for every column count, widest first', () => {
  expect(Object.keys(BREAKPOINT_WIDTHS)).toEqual([...BREAKPOINTS]);
  expect(Object.keys(GRID_COLUMNS)).toEqual([...BREAKPOINTS]);
});

// Layouts come from saved JSON that anyone may have edited by hand, so fast-check writes them.
const whole = (min: number, max: number) =>
  fc.oneof(fc.integer({ min, max: 30 }), fc.integer({ min, max }));
// Ids are free text. These ones try to break out of a CSS value.
const id = fc.oneof(
  fc.string({ minLength: 1, maxLength: 8 }),
  fc.constantFrom('1/1;color:red', 'a}body{display:none', 'url(//evil.example)', '--lg', 'x"y'),
);
const itemsUpTo = (max: number) =>
  fc.uniqueArray(id, { maxLength: 8 }).chain((ids) =>
    fc.tuple(
      ...ids.map((i) =>
        fc.record({
          i: fc.constant(i),
          x: whole(0, max),
          y: whole(0, max),
          w: whole(1, max),
          h: whole(1, max),
        }),
      ),
    ),
  ) as fc.Arbitrary<LayoutItem[]>;
// Small enough that a column of them still adds up exactly.
const items = itemsUpTo(2 ** 40);
// The largest numbers a saved layout can hold.
const hugeItems = itemsUpTo(Number.MAX_SAFE_INTEGER);
const breakpoint = fc.constantFrom(...BREAKPOINTS);
const overlap = (a: LayoutItem, b: LayoutItem) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('properties', () => {
  it('placeLayout keeps every tile, inside the columns, without overlaps and packed', () => {
    fc.assert(
      fc.property(items, breakpoint, (layout, bp) => {
        const cols = GRID_COLUMNS[bp];
        const placed = placeLayout(layout, cols);
        expect(placed.map((item) => item.i)).toEqual(layout.map((item) => item.i));
        placed.forEach((item, index) => {
          expect(item.x).toBeGreaterThanOrEqual(0);
          expect(item.w).toBeGreaterThanOrEqual(1);
          expect(item.x + item.w).toBeLessThanOrEqual(cols);
          expect(item.h).toBe(layout[index]!.h);
          expect(placed.some((other) => other !== item && overlap(item, other))).toBe(false);
        });
        // Already where the grid will put them: placing again changes nothing.
        expect(placeLayout(placed, cols)).toEqual(placed);
      }),
    );
  });

  it('gridCells writes only whole numbers into the style, whatever the ids are', () => {
    fc.assert(
      fc.property(items, hugeItems, (lg, xs) => {
        const layouts = { lg: placeLayout(lg, 12), xs };
        for (const item of [...lg, ...xs]) {
          const cells = gridCells(layouts, item.i) as Record<string, string | number>;
          for (const [name, value] of Object.entries(cells)) {
            expect(['--lg', '--lg-x', '--lg-w', '--xs', '--xs-x', '--xs-w']).toContain(name);
            if (typeof value === 'string') expect(value).toMatch(/^[1-9]\d*\/span [1-9]\d*$/);
            else expect(Number.isSafeInteger(value) && value >= 0).toBe(true);
          }
        }
      }),
    );
  });

  it('a layout that loads gives cells a 12-column grid can hold', () => {
    fc.assert(
      fc.property(items, (lg) => {
        const loaded = loadDashboard({
          version: 2,
          layout: { lg },
          widgets: lg.map((item) => ({ id: item.i, type: 'kpi', queries: [] })),
        });
        fc.pre(loaded.ok);
        if (!loaded.ok) return;
        const placed = placeLayout(loaded.dashboard.layout.lg, 12);
        for (const item of placed) {
          const cells = gridCells({ lg: placed }, item.i) as Record<string, number>;
          expect(cells['--lg-w']).toBeGreaterThanOrEqual(1);
          expect(cells['--lg-x']! + cells['--lg-w']!).toBeLessThanOrEqual(12);
        }
      }),
    );
  });
});
