import * as z from 'zod/mini';
import { atLeast, nonEmpty } from './checks';
import * as z4 from 'zod/v4/core';
import {
  isVariableBinding,
  jsonValueSchema,
  paramsSchema,
  type JsonValue,
  type Params,
} from './bindings';
import type { DataSourceRegistry } from './data-sources';
import { resolveSlot, type WidgetTypeRegistry } from './widget-types';

export const CURRENT_DASHBOARD_VERSION = 2;

/** react-grid-layout's default breakpoints, widest first. */
export const BREAKPOINTS = ['lg', 'md', 'sm', 'xs', 'xxs'] as const;
export type Breakpoint = (typeof BREAKPOINTS)[number];

/** A widget's place on the grid, in grid units. `i` is the widget's id. */
export interface LayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** `lg` is always stored. Smaller breakpoints are stored only once someone edits at that size. */
export type DashboardLayout = { lg: LayoutItem[] } & Partial<
  Record<Exclude<Breakpoint, 'lg'>, LayoutItem[]>
>;

export interface WidgetQuery {
  /** The widget type's input slot this query fills. */
  slot: string;
  dataSourceId: string;
  params?: Params;
}

export interface WidgetInstance {
  id: string;
  type: string;
  title?: string;
  queries: WidgetQuery[];
  options?: Record<string, JsonValue>;
  /** Seconds between automatic refreshes. At least 5. Omit for no automatic refresh. */
  refreshInterval?: number;
}

/** A date range variable's value. Both ends are `YYYY-MM-DD` calendar dates, inclusive. */
export interface DateRange {
  from: string;
  to: string;
}

export type VariableValue = string | number | DateRange;

interface VariableBase {
  /** A letter, then letters, digits or underscores, 64 characters at most. Unique in the dashboard. */
  name: string;
  /** Shown to viewers. Falls back to `name`. */
  label?: string;
}

/** An input several widgets share. Params read it with `{ "$var": name }`. */
export type DashboardVariable =
  | (VariableBase & { type: 'text'; default?: string })
  | (VariableBase & { type: 'number'; default?: number })
  | (VariableBase & {
      type: 'select';
      options: { value: string; label?: string }[];
      default?: string;
    })
  | (VariableBase & { type: 'dateRange'; default?: DateRange });

export interface Dashboard {
  /**
   * 2 for anything this release saves. 1 is accepted so existing code compiles; it is upgraded
   * on load.
   */
  version: 1 | typeof CURRENT_DASHBOARD_VERSION;
  title?: string;
  variables?: DashboardVariable[];
  /**
   * Seconds between automatic refreshes for widgets that don't set their own `refreshInterval`.
   * At least 5. Omit for no automatic refresh.
   */
  refreshInterval?: number;
  layout: DashboardLayout;
  widgets: WidgetInstance[];
}

const layoutItemSchema = z.object({
  i: nonEmpty,
  x: atLeast(0, true),
  y: atLeast(0, true),
  w: atLeast(1, true),
  h: atLeast(1, true),
});
const layoutItems = z.array(layoutItemSchema);
const optionsSchema = z.array(z.looseObject({ value: nonEmpty, label: z.optional(z.string()) }));

// looseObject keeps fields tileloom doesn't know about, so an app's own metadata on a dashboard
// or widget survives a load and save.
export const dashboardSchema = z.looseObject({
  version: z.literal(CURRENT_DASHBOARD_VERSION),
  title: z.optional(z.string()),
  refreshInterval: z.optional(atLeast(5)),
  // The rest of a variable (its name pattern, default and options) is checked by variableErrors.
  variables: z.optional(
    z.array(
      z.looseObject({
        name: z.string(),
        type: z.enum(['text', 'number', 'select', 'dateRange']),
        label: z.optional(z.string()),
      }),
    ),
  ),
  layout: z.object({
    lg: layoutItems,
    md: z.optional(layoutItems),
    sm: z.optional(layoutItems),
    xs: z.optional(layoutItems),
    xxs: z.optional(layoutItems),
  }),
  widgets: z.array(
    z.looseObject({
      id: nonEmpty,
      type: nonEmpty,
      title: z.optional(z.string()),
      queries: z.array(
        z.object({
          slot: nonEmpty,
          dataSourceId: nonEmpty,
          params: z.optional(paramsSchema),
        }),
      ),
      options: z.optional(z.record(z.string(), jsonValueSchema)),
      refreshInterval: z.optional(atLeast(5)),
    }),
  ),
});

/** A problem found in a dashboard. `path` points into the JSON, like `widgets[2].queries[0]`. */
export interface DashboardIssue {
  path: string;
  message: string;
}

export type DashboardValidation =
  | { ok: true; dashboard: Dashboard; warnings: DashboardIssue[] }
  | { ok: false; errors: DashboardIssue[]; warnings: DashboardIssue[] };

export interface ValidateOptions {
  widgetTypes?: WidgetTypeRegistry;
  dataSources?: DataSourceRegistry;
}

function formatPath(path: readonly PropertyKey[]): string {
  return path
    .map((part, index) =>
      typeof part === 'number' ? `[${part}]` : `${index === 0 ? '' : '.'}${String(part)}`,
    )
    .join('');
}

function duplicateIssues(ids: string[], path: string, what: string): DashboardIssue[] {
  const seen = new Set<string>();
  const issues: DashboardIssue[] = [];
  ids.forEach((id, index) => {
    if (seen.has(id))
      issues.push({ path: `${path}[${index}]`, message: `Duplicate ${what} "${id}".` });
    seen.add(id);
  });
  return issues;
}

const zodIssues = (error: z4.$ZodError, prefix = ''): DashboardIssue[] =>
  error.issues.map((issue) => ({
    path: prefix + formatPath(issue.path) || '(root)',
    message: issue.message,
  }));

const isDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  // Date.parse rolls 2026-02-30 over to March, so the date has to survive the trip back.
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
};

/** True when `value` is one this variable can hold: what its `default` may be. */
export function isVariableValue(
  variable: DashboardVariable,
  value: unknown,
): value is VariableValue {
  const { type } = variable;
  if (type === 'text') return typeof value === 'string';
  if (type === 'number') return Number.isFinite(value);
  if (type === 'select') return variable.options.some((option) => option.value === value);
  // Own properties only, so nothing inherited passes for a date.
  const range = value as DateRange;
  return (
    value != null &&
    Object.hasOwn(range, 'from') &&
    Object.hasOwn(range, 'to') &&
    isDate(range.from) &&
    isDate(range.to) &&
    range.from <= range.to
  );
}

function variableErrors(variables: readonly DashboardVariable[]): DashboardIssue[] {
  const errors = duplicateIssues(
    variables.map((variable) => variable.name),
    'variables',
    'variable name',
  );
  if (variables.length > 50) {
    errors.push({ path: 'variables', message: 'A dashboard takes at most 50 variables.' });
  }
  variables.forEach((variable, index) => {
    const at = `variables[${index}]`;
    const { name, type } = variable;
    const add = (path: string, message: string) => errors.push({ path: at + path, message });
    if (!/^[A-Za-z]\w{0,63}$/.test(name)) {
      add(
        '.name',
        `Invalid variable name "${name}". Start with a letter, then use letters, digits or underscores, 64 characters at most.`,
      );
    }
    if (type === 'select') {
      const parsed = optionsSchema.safeParse(variable.options);
      if (!parsed.success) {
        errors.push(...zodIssues(parsed.error, `${at}.options`));
        return;
      }
      const values = parsed.data.map((option) => option.value);
      if (values.length < 1 || values.length > 200) {
        add('.options', 'A select variable needs between 1 and 200 options.');
      }
      errors.push(...duplicateIssues(values, `${at}.options`, 'option value'));
    }
    // No default: a text variable starts empty and the others start unset.
    if (variable.default !== undefined && !isVariableValue(variable, variable.default)) {
      add(
        '.default',
        type === 'select'
          ? 'The default must be the value of one of the options.'
          : type === 'dateRange'
            ? 'A date range default must be { "from", "to" } with real YYYY-MM-DD dates and "from" on or before "to".'
            : `The default of a ${type} variable must be a ${type === 'text' ? 'string' : 'number'}.`,
      );
    }
  });
  return errors;
}

/**
 * Starting values: each variable's default; a text variable without one starts as ''. Others
 * without a default are left out.
 */
export function variableDefaults(
  variables: readonly DashboardVariable[] = [],
): Record<string, VariableValue> {
  return Object.fromEntries(
    variables.flatMap((variable) => {
      const value = variable.default ?? (variable.type === 'text' ? '' : undefined);
      return value === undefined ? [] : [[variable.name, value]];
    }),
  );
}

function widgetWarnings(dashboard: Dashboard, options: ValidateOptions): DashboardIssue[] {
  const warnings: DashboardIssue[] = [];
  const { widgetTypes, dataSources } = options;

  dashboard.widgets.forEach((widget, w) => {
    const at = `widgets[${w}]`;
    const queries = widget.queries;

    queries.forEach((query, q) => {
      for (const [key, value] of Object.entries(query.params ?? {})) {
        if (!isVariableBinding(value)) continue;
        const [first, ...rest] = value.$var.split('.');
        const name = first || value.$var;
        const part = rest.join('.');
        const variable = dashboard.variables?.find((entry) => entry.name === name);
        const message = !variable
          ? `Unknown variable "${name}". Add it to "variables" or fix the name.`
          : rest.length > 0 &&
            !(variable.type === 'dateRange' && (part === 'from' || part === 'to')) &&
            `Variable "${name}" has no "${part}". Only a date range has parts: "from" and "to".`;
        if (message) warnings.push({ path: `${at}.queries[${q}].params.${key}`, message });
      }
    });

    if (dataSources) {
      queries.forEach((query, q) => {
        if (!dataSources.has(query.dataSourceId)) {
          warnings.push({
            path: `${at}.queries[${q}].dataSourceId`,
            message: `Unknown data source "${query.dataSourceId}". The query can't run until it's registered.`,
          });
        }
      });
    }

    if (!widgetTypes) return;
    const definition = widgetTypes.get(widget.type);
    if (!definition) {
      warnings.push({
        path: `${at}.type`,
        message: `Unknown widget type "${widget.type}". It renders as a placeholder and is kept as is when saved.`,
      });
      return;
    }

    queries.forEach((query, q) => {
      const slot = definition.inputs[query.slot];
      if (!slot) {
        warnings.push({
          path: `${at}.queries[${q}].slot`,
          message: `Widget type "${widget.type}" has no input slot "${query.slot}".`,
        });
        return;
      }
      const source = dataSources?.get(query.dataSourceId);
      if (source && !slot.shapes.includes(source.returns)) {
        warnings.push({
          path: `${at}.queries[${q}]`,
          message: `Data source "${source.id}" returns ${source.returns}, but slot "${query.slot}" accepts ${slot.shapes.join(' or ')}.`,
        });
      }
    });

    for (const [key, rawSlot] of Object.entries(definition.inputs)) {
      const slot = resolveSlot(rawSlot);
      const count = queries.filter((query) => query.slot === key).length;
      if (slot.required && count === 0) {
        warnings.push({ path: `${at}.queries`, message: `Slot "${key}" needs a data source.` });
      }
      if (count > slot.max) {
        warnings.push({
          path: `${at}.queries`,
          message: `Slot "${key}" takes at most ${slot.max} ${slot.max === 1 ? 'query' : 'queries'}, found ${count}.`,
        });
      }
    }

    if (definition.optionsSchema) {
      const parsed = z4.safeParse(definition.optionsSchema, widget.options ?? {});
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          warnings.push({
            path: `${at}.options${issue.path.length > 0 ? `.${formatPath(issue.path)}` : ''}`,
            message: issue.message,
          });
        }
      }
    }
  });

  return warnings;
}

/**
 * Checks a dashboard of the current version; `loadDashboard` upgrades an older one first. Errors
 * mean it can't be rendered: invalid structure, duplicate ids or a bad variable declaration. Warnings describe widgets that will render in an error or
 * placeholder state, such as an unknown widget type, so one bad widget doesn't hide the rest.
 * Pass the registries to check types, data sources, slots and options too.
 */
export function validateDashboard(
  input: unknown,
  options: ValidateOptions = {},
): DashboardValidation {
  const version = (input as { version?: number } | null)?.version;
  if (Number.isInteger(version) && version! > 0 && version! < CURRENT_DASHBOARD_VERSION) {
    return {
      ok: false,
      errors: [
        {
          path: 'version',
          message: `This dashboard is version ${version}, and validateDashboard checks version ${CURRENT_DASHBOARD_VERSION}. Use loadDashboard, which upgrades saved dashboards first.`,
        },
      ],
      warnings: [],
    };
  }
  const parsed = dashboardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: zodIssues(parsed.error), warnings: [] };
  const dashboard = parsed.data as Dashboard;

  const errors = variableErrors(dashboard.variables ?? []);
  errors.push(
    ...duplicateIssues(
      dashboard.widgets.map((widget) => widget.id),
      'widgets',
      'widget id',
    ),
  );
  for (const breakpoint of BREAKPOINTS) {
    const items = dashboard.layout[breakpoint];
    if (items) {
      errors.push(
        ...duplicateIssues(
          items.map((item) => item.i),
          `layout.${breakpoint}`,
          'layout item',
        ),
      );
    }
  }
  if (errors.length > 0) return { ok: false, errors, warnings: [] };

  const widgetIds = new Set(dashboard.widgets.map((widget) => widget.id));
  const placed = new Set(dashboard.layout.lg.map((item) => item.i));
  const warnings: DashboardIssue[] = [];
  dashboard.widgets.forEach((widget, index) => {
    if (!placed.has(widget.id)) {
      warnings.push({
        path: `widgets[${index}]`,
        message: `Widget "${widget.id}" has no lg layout item. It will be placed in the first free spot.`,
      });
    }
  });
  for (const breakpoint of BREAKPOINTS) {
    dashboard.layout[breakpoint]?.forEach((item, index) => {
      if (!widgetIds.has(item.i)) {
        warnings.push({
          path: `layout.${breakpoint}[${index}]`,
          message: `Layout item "${item.i}" doesn't match any widget and is ignored.`,
        });
      }
    });
  }
  warnings.push(...widgetWarnings(dashboard, options));

  return { ok: true, dashboard, warnings };
}

/** An empty dashboard of the current version. */
export function createDashboard(title?: string): Dashboard {
  return {
    version: CURRENT_DASHBOARD_VERSION,
    ...(title === undefined ? {} : { title }),
    layout: { lg: [] },
    widgets: [],
  };
}
