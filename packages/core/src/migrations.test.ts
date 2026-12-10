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
    expect(() => migrateDashboard({ version: 3 })).toThrow(
      /version 3, but this release of tileloom supports up to version 2/,
    );
  });

  it.each([null, [], 'x', {}, { version: '1' }, { version: 0 }, { version: 1.5 }])(
    'throws for %j',
    (input) => {
      expect(() => migrateDashboard(input)).toThrow(DashboardVersionError);
    },
  );

  it('ships one step, from version 1 to 2, that changes nothing', () => {
    expect(MIGRATIONS).toHaveLength(1);
    const [step] = MIGRATIONS;
    const saved = { version: 1, title: 'Sales', layout: { lg: [] }, widgets: [], appMeta: [1] };
    expect(step?.from).toBe(1);
    expect(step?.migrate(saved)).toBe(saved);
  });

  it('upgrades a version 1 dashboard to 2 and leaves the rest alone', () => {
    const saved = {
      version: 1,
      title: 'Sales',
      refreshInterval: 60,
      layout: { lg: [{ i: 'a', x: 0, y: 0, w: 4, h: 4 }] },
      widgets: [
        {
          id: 'a',
          type: 'kpi',
          queries: [{ slot: 'value', dataSourceId: 'revenue', params: { id: { $ctx: 'id' } } }],
        },
      ],
      appMeta: { owner: 'ops' },
    };
    const before = structuredClone(saved);
    const migrated = migrateDashboard(saved);
    expect(migrated).toEqual({ ...saved, version: 2 });
    expect(Object.hasOwn(migrated as object, 'variables')).toBe(false);
    expect(saved).toEqual(before);
  });
});

describe('loadDashboard', () => {
  it('migrates and validates', () => {
    expect(loadDashboard(createDashboard())).toMatchObject({ ok: true, warnings: [] });
  });

  it('loads a version 1 dashboard as version 2', () => {
    const saved = { version: 1, title: 'Sales', layout: { lg: [] }, widgets: [] };
    expect(loadDashboard(saved)).toEqual({
      ok: true,
      dashboard: { ...saved, version: 2 },
      warnings: [],
    });
  });

  it('refuses a dashboard from a newer release', () => {
    const result = loadDashboard({ version: 3, layout: { lg: [] }, widgets: [] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]?.message).toMatch(/supports up to version 2/);
  });

  it('reads a version 1 param that looks like a variable binding as one, and warns', () => {
    const result = loadDashboard({
      version: 1,
      layout: { lg: [{ i: 'a', x: 0, y: 0, w: 4, h: 4 }] },
      widgets: [
        {
          id: 'a',
          type: 'kpi',
          queries: [{ slot: 'value', dataSourceId: 'revenue', params: { filter: { $var: 'x' } } }],
        },
      ],
    });
    expect(result).toMatchObject({
      ok: true,
      warnings: [
        {
          path: 'widgets[0].queries[0].params.filter',
          message: 'Unknown variable "x". Add it to "variables" or fix the name.',
        },
      ],
    });
  });

  it('checks a top-level "variables" field that a version 1 dashboard already had', () => {
    const result = loadDashboard({
      version: 1,
      layout: { lg: [] },
      widgets: [],
      variables: 'mine',
    });
    expect(result).toMatchObject({ ok: false, errors: [{ path: 'variables' }] });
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
