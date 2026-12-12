import { describe, expect, it } from 'vitest';
import { thin } from './thin';

type Point = [number, number | null];
const index = (_: Point, i: number) => i;

describe('thin', () => {
  it('returns short lines as they are', () => {
    const points: Point[] = [
      [0, 1],
      [1, 2],
      [2, 3],
    ];
    expect(thin(points, index, 10)).toBe(points);
  });

  it('keeps the first and last points and returns exactly the limit', () => {
    const points: Point[] = Array.from({ length: 10_000 }, (_, i) => [i, Math.sin(i / 50)]);
    const out = thin(points, index, 100);
    expect(out).toHaveLength(100);
    expect(out[0]).toBe(points[0]);
    expect(out.at(-1)).toBe(points.at(-1));
  });

  it('keeps a lone spike', () => {
    const points: Point[] = Array.from({ length: 10_000 }, (_, i) => [i, i === 5_000 ? 1_000 : 0]);
    expect(thin(points, index, 50)).toContain(points[5_000]);
  });

  it('keeps a gap', () => {
    const points: Point[] = Array.from({ length: 10_000 }, (_, i) => [i, i === 7_000 ? null : 1]);
    expect(thin(points, index, 50).some(([, y]) => y === null)).toBe(true);
  });

  it('keeps points in x order', () => {
    const points: Point[] = Array.from({ length: 5_000 }, (_, i) => [i, (i * 7919) % 97]);
    const xs = thin(points, index, 200).map(([x]) => x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });
});
