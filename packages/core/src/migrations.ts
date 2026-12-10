import {
  CURRENT_DASHBOARD_VERSION,
  validateDashboard,
  type DashboardValidation,
  type ValidateOptions,
} from './dashboard';

/** Upgrades a saved dashboard from one schema version to the next. */
export interface Migration {
  from: number;
  migrate(dashboard: Record<string, unknown>): Record<string, unknown>;
}

/**
 * Built-in migrations, one per version step. Version 2 added `variables` and the `$var` binding
 * and changed nothing that version 1 already had, so its step returns the dashboard as it is.
 * When the schema changes, bump CURRENT_DASHBOARD_VERSION and add `{ from: 2, migrate }` here.
 */
export const MIGRATIONS: readonly Migration[] = [{ from: 1, migrate: (dashboard) => dashboard }];

export class DashboardVersionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DashboardVersionError';
  }
}

export interface MigrateOptions {
  /** Defaults to the built-in migrations. Mainly for tests. */
  migrations?: readonly Migration[];
  /** Defaults to CURRENT_DASHBOARD_VERSION. Mainly for tests. */
  targetVersion?: number;
}

/**
 * Upgrades a saved dashboard to the current schema version, one step at a time. The input is
 * not modified. Throws DashboardVersionError if the version is missing, unknown, or newer than
 * this release of tileloom understands (the dashboard was saved by a newer version).
 */
export function migrateDashboard(input: unknown, options: MigrateOptions = {}): unknown {
  const migrations = options.migrations ?? MIGRATIONS;
  const target = options.targetVersion ?? CURRENT_DASHBOARD_VERSION;

  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new DashboardVersionError('A dashboard must be a JSON object.');
  }
  const version = (input as { version?: unknown }).version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new DashboardVersionError('The dashboard has no valid "version" field.');
  }
  if (version > target) {
    throw new DashboardVersionError(
      `The dashboard is version ${version}, but this release of tileloom supports up to version ${target}. Upgrade @tileloom packages to load it.`,
    );
  }

  let current = structuredClone(input) as Record<string, unknown>;
  for (let from = version; from < target; from++) {
    const step = migrations.find((migration) => migration.from === from);
    if (!step) {
      throw new DashboardVersionError(`There's no migration from dashboard version ${from}.`);
    }
    current = { ...step.migrate(current), version: from + 1 };
  }
  return current;
}

/**
 * Migrates and validates saved dashboard JSON in one step: what most apps want when loading
 * from storage. A version problem is reported as an error, not thrown.
 */
export function loadDashboard(
  input: unknown,
  options: ValidateOptions & MigrateOptions = {},
): DashboardValidation {
  let migrated: unknown;
  try {
    migrated = migrateDashboard(input, options);
  } catch (error) {
    if (error instanceof DashboardVersionError) {
      return { ok: false, errors: [{ path: 'version', message: error.message }], warnings: [] };
    }
    throw error;
  }
  return validateDashboard(migrated, options);
}
