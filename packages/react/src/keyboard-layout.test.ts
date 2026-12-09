import { describe, expect, it } from 'vitest';
import type { LayoutItem } from '@tileloom/core';
import { nudgeLayout } from './keyboard-layout';

const item = (i: string, x: number, y: number, w: number, h: number): LayoutItem => ({
  i,
  x,
  y,
  w,
  h,
});
const find = (layout: LayoutItem[] | null, id: string) => layout?.find((entry) => entry.i === id);

describe('nudgeLayout', () => {
  const layout = [item('a', 0, 0, 4, 2), item('b', 4, 0, 4, 2), item('c', 0, 2, 4, 2)];

  it('moves a tile sideways by one column', () => {
    expect(find(nudgeLayout(layout, 'b', { dx: 1 }, 12), 'b')).toEqual(item('b', 5, 0, 4, 2));
  });

  it('stops at the edges of the grid', () => {
    expect(nudgeLayout(layout, 'a', { dx: -1 }, 12)).toBeNull();
    expect(nudgeLayout([item('a', 8, 0, 4, 2)], 'a', { dx: 1 }, 12)).toBeNull();
    expect(nudgeLayout(layout, 'a', { dy: -1 }, 12)).toBeNull();
  });

  it('swaps with the tile below when moving down, and never overlaps', () => {
    const next = nudgeLayout(layout, 'a', { dy: 1 }, 12);
    expect(find(next, 'c')!.y).toBe(0);
    expect(find(next, 'a')!.y).toBeGreaterThan(0);
    const cells = new Set<string>();
    for (const entry of next!) {
      for (let x = entry.x; x < entry.x + entry.w; x++) {
        for (let y = entry.y; y < entry.y + entry.h; y++) {
          expect(cells.has(`${x},${y}`)).toBe(false);
          cells.add(`${x},${y}`);
        }
      }
    }
  });

  it('resizes within the grid and pushes neighbours down', () => {
    const wider = nudgeLayout(layout, 'a', { dw: 1 }, 12);
    expect(find(wider, 'a')).toEqual(item('a', 0, 0, 5, 2));
    // b overlapped the wider a, so it moved out of the way.
    expect(find(wider, 'b')!.y).toBeGreaterThanOrEqual(2);
    expect(nudgeLayout([item('a', 0, 0, 12, 2)], 'a', { dw: 1 }, 12)).toBeNull();
  });

  it('respects the widget type minimum size', () => {
    expect(nudgeLayout([item('a', 0, 0, 3, 2)], 'a', { dw: -1 }, 12, { w: 3, h: 2 })).toBeNull();
    expect(
      find(nudgeLayout([item('a', 0, 0, 3, 2)], 'a', { dh: 1 }, 12, { w: 3, h: 2 }), 'a'),
    ).toEqual(item('a', 0, 0, 3, 3));
  });

  it('ignores an unknown id', () => {
    expect(nudgeLayout(layout, 'zzz', { dx: 1 }, 12)).toBeNull();
  });
});
