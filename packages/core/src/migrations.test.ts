import { describe, expect, it } from 'vitest';
import { createDashboard } from './dashboard';
import {
  DashboardVersionError,
  loadDashboard,
  migrateDashboard,
  MIGRATIONS,
  type Migration,
} from './migrations';

describe('migrateDashboard', () => {
  it('returns a copy of a current dashboard', () => {
    const input = createDashboard('Sales');
    const output = migrateDashboard(input);
    expect(output).toEqual(input);
    expect(output).not.toBe(input);
  });

  it('runs each step in order and sets the version after each one', () => {
    const migrations: Migration[] = [
      { from: 2, migrate: (d) => ({ ...d, steps: [...(d.steps as string[]), '2→3'] }) },
      { from: 1, migrate: (d) => ({ ...d, steps: ['1→2'], version: 99 }) },
    ];
    const input = { version: 1, layout: { lg: [] }, widgets: [] };
    expect(migrateDashboard(input, { migrations, targetVersion: 3 })).toEqual({
      version: 3,
      layout: { lg: [] },
      widgets: [],
      steps: ['1→2', '2→3'],
    });
    expect(input).toEqual({ version: 1, layout: { lg: [] }, widgets: [] });
  });

  it('throws when a step is missing', () => {
    expect(() => migrateDashboard({ version: 1 }, { migrations: [], targetVersion: 2 })).toThrow(
      "There's no migration from dashboard version 1.",
    );
  });

  it('throws for a dashboard saved by a newer version', () => {
    expect(() => migrateDashboard({ version: 2 })).toThrow(
      /version 2, but this release of tileloom supports up to version 1/,
    );
  });

  it.each([null, [], 'x', {}, { version: '1' }, { version: 0 }, { version: 1.5 }])(
    'throws for %j',
    (input) => {
      expect(() => migrateDashboard(input)).toThrow(DashboardVersionError);
    },
  );

  it('ships no built-in migrations while version 1 is the only schema', () => {
    expect(MIGRATIONS).toEqual([]);
  });
});

describe('loadDashboard', () => {
  it('migrates and validates', () => {
    expect(loadDashboard(createDashboard())).toMatchObject({ ok: true, warnings: [] });
  });

  it('reports version problems as errors instead of throwing', () => {
    expect(loadDashboard({ version: 7 })).toEqual({
      ok: false,
      errors: [{ path: 'version', message: expect.stringContaining('Upgrade @tileloom packages') }],
      warnings: [],
    });
  });

  it('rethrows unexpected errors from a migration', () => {
    const migrations: Migration[] = [
      {
        from: 1,
        migrate: () => {
          throw new RangeError('bug');
        },
      },
    ];
    expect(() => loadDashboard({ version: 1 }, { migrations, targetVersion: 2 })).toThrow(
      RangeError,
    );
  });
});
