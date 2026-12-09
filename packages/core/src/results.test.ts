import { describe, expect, expectTypeOf, it } from 'vitest';
import type * as z from 'zod/mini';
import {
  isEmptyResult,
  RESULT_SHAPES,
  resultSchemas,
  validateResult,
  type ScalarResult,
  type SeriesResult,
  type TableResult,
} from './results';

describe('result schemas', () => {
  it('infer exactly the public types', () => {
    expectTypeOf<z.infer<typeof resultSchemas.scalar>>().toEqualTypeOf<ScalarResult>();
    expectTypeOf<z.infer<typeof resultSchemas.table>>().toEqualTypeOf<TableResult>();
    expectTypeOf<z.infer<typeof resultSchemas.series>>().toEqualTypeOf<SeriesResult>();
  });

  it('has a schema for every shape', () => {
    expect(Object.keys(resultSchemas).sort()).toEqual([...RESULT_SHAPES].sort());
  });
});

describe('validateResult: scalar', () => {
  it('accepts a number with label, unit and previous', () => {
    const data = { value: 42, label: 'Orders', unit: 'USD', previous: 40 };
    expect(validateResult('scalar', data)).toEqual({ ok: true, value: data });
  });

  it('accepts null as "no data"', () => {
    expect(validateResult('scalar', { value: null }).ok).toBe(true);
  });

  it('rejects a missing value', () => {
    const result = validateResult('scalar', { label: 'Orders' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0]).toMatch(/^value:/);
  });

  it('rejects non-objects with a root issue', () => {
    const result = validateResult('scalar', 42);
    expect(result).toMatchObject({ ok: false, issues: [expect.stringMatching(/^\(root\):/)] });
  });
});

describe('validateResult: table', () => {
  const columns = [
    { key: 'name', type: 'string' },
    { key: 'total', label: 'Total', type: 'number' },
    { key: 'placed', type: 'date' },
    { key: 'paid', type: 'boolean' },
  ] as const;

  it('accepts rows that match their column types', () => {
    const data = {
      columns: [...columns],
      rows: [
        { name: 'A', total: 10, placed: '2026-12-01', paid: true },
        { name: 'B', total: 5.5, placed: new Date('2026-12-02'), paid: false },
        { name: 'C', total: null, placed: 1764633600000, paid: null },
      ],
    };
    expect(validateResult('table', data).ok).toBe(true);
  });

  it('rejects cells that are not a supported value type', () => {
    const data = { columns: [{ key: 'a', type: 'string' }], rows: [{ a: { nested: true } }] };
    expect(validateResult('table', data)).toEqual({
      ok: false,
      issues: ['rows[0].a: expected string, got {"nested":true}'],
    });
  });

  it('describes invalid Date objects', () => {
    const data = { columns: [{ key: 'd', type: 'date' }], rows: [{ d: new Date('nope') }] };
    expect(validateResult('table', data)).toEqual({
      ok: false,
      issues: ['rows[0].d: expected date, got Invalid Date'],
    });
  });

  it('allows a row to omit a column', () => {
    const data = { columns: [...columns], rows: [{ name: 'A' }] };
    expect(validateResult('table', data).ok).toBe(true);
  });

  it('reports every cell that does not match its column type', () => {
    const data = {
      columns: [...columns],
      rows: [
        { name: 1, total: '10', placed: 'not a date', paid: true },
        { name: 'B', total: Number.NaN, placed: '2026-12-02', paid: 'yes' },
      ],
    };
    const result = validateResult('table', data);
    expect(result).toEqual({
      ok: false,
      issues: [
        'rows[0].name: expected string, got 1',
        'rows[0].total: expected number, got "10"',
        'rows[0].placed: expected date, got "not a date"',
        'rows[1].total: expected number, got NaN',
        'rows[1].paid: expected boolean, got "yes"',
      ],
    });
  });

  it('rejects duplicate column keys', () => {
    const data = {
      columns: [
        { key: 'a', type: 'string' },
        { key: 'a', type: 'number' },
      ],
      rows: [],
    };
    expect(validateResult('table', data)).toEqual({
      ok: false,
      issues: ['columns: duplicate key "a"'],
    });
  });

  it('rejects an unknown column type with its path', () => {
    const data = { columns: [{ key: 'a', type: 'money' }], rows: [] };
    const result = validateResult('table', data);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0]).toMatch(/^columns\[0\]\.type:/);
  });

  it('rejects an empty column key', () => {
    const result = validateResult('table', { columns: [{ key: '', type: 'string' }], rows: [] });
    expect(result.ok).toBe(false);
  });
});

describe('validateResult: series', () => {
  it('accepts date x values in any supported form, and null gaps', () => {
    const data = {
      x: { type: 'date', label: 'Day' },
      series: [
        {
          key: 'orders',
          label: 'Orders',
          points: [
            ['2026-12-01', 3],
            [new Date('2026-12-02'), null],
            [1764806400000, 7],
          ],
        },
      ],
    };
    expect(validateResult('series', data).ok).toBe(true);
  });

  it('accepts string categories', () => {
    const data = {
      x: { type: 'string' },
      series: [
        {
          key: 'a',
          points: [
            ['North', 1],
            ['South', 2],
          ],
        },
      ],
    };
    expect(validateResult('series', data).ok).toBe(true);
  });

  it('reports x values that do not match the axis type', () => {
    const data = {
      x: { type: 'number' },
      series: [
        {
          key: 'a',
          points: [
            [1, 1],
            ['2', 2],
          ],
        },
      ],
    };
    expect(validateResult('series', data)).toEqual({
      ok: false,
      issues: ['series[0].points[1][0]: expected number, got "2"'],
    });
  });

  it('rejects duplicate series keys', () => {
    const data = {
      x: { type: 'number' },
      series: [
        { key: 'a', points: [] },
        { key: 'a', points: [] },
      ],
    };
    expect(validateResult('series', data)).toEqual({
      ok: false,
      issues: ['series: duplicate key "a"'],
    });
  });

  it('rejects malformed points', () => {
    const data = { x: { type: 'number' }, series: [{ key: 'a', points: [[1]] }] };
    expect(validateResult('series', data).ok).toBe(false);
  });
});

describe('isEmptyResult', () => {
  it('treats a null scalar as empty, but not zero or an empty string', () => {
    expect(isEmptyResult({ shape: 'scalar', data: { value: null } })).toBe(true);
    expect(isEmptyResult({ shape: 'scalar', data: { value: 0 } })).toBe(false);
    expect(isEmptyResult({ shape: 'scalar', data: { value: '' } })).toBe(false);
  });

  it('treats a table without rows as empty', () => {
    const columns = [{ key: 'n', type: 'number' as const }];
    expect(isEmptyResult({ shape: 'table', data: { columns, rows: [] } })).toBe(true);
    expect(isEmptyResult({ shape: 'table', data: { columns, rows: [{ n: 1 }] } })).toBe(false);
  });

  it('treats series without any non-null point as empty', () => {
    const x = { type: 'number' as const };
    expect(isEmptyResult({ shape: 'series', data: { x, series: [] } })).toBe(true);
    expect(
      isEmptyResult({
        shape: 'series',
        data: {
          x,
          series: [
            { key: 'a', points: [[1, null]] },
            { key: 'b', points: [] },
          ],
        },
      }),
    ).toBe(true);
    expect(
      isEmptyResult({ shape: 'series', data: { x, series: [{ key: 'a', points: [[1, 0]] }] } }),
    ).toBe(false);
  });
});
