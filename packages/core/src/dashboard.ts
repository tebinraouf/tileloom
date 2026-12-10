import * as z from 'zod/mini';
import * as z4 from 'zod/v4/core';
import { jsonValueSchema, paramsSchema, type JsonValue, type Params } from './bindings';
import type { DataSourceRegistry } from './data-sources';
import { resolveSlot, type WidgetTypeRegistry } from './widget-types';

export const CURRENT_DASHBOARD_VERSION = 1;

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

export interface Dashboard {
  version: typeof CURRENT_DASHBOARD_VERSION;
  title?: string;
  /**
   * Seconds between automatic refreshes for widgets that don't set their own `refreshInterval`.
   * At least 5. Omit for no automatic refresh.
   */
  refreshInterval?: number;
  layout: DashboardLayout;
  widgets: WidgetInstance[];
}

const gridInt = z.int().check(z.gte(0));
const layoutItemSchema = z.object({
  i: z.string().check(z.minLength(1)),
  x: gridInt,
  y: gridInt,
  w: z.int().check(z.gte(1)),
  h: z.int().check(z.gte(1)),
});
const layoutItems = z.array(layoutItemSchema);

// looseObject keeps fields tileloom doesn't know about, so an app's own metadata on a dashboard
// or widget survives a load and save.
export const dashboardSchema = z.looseObject({
  version: z.literal(CURRENT_DASHBOARD_VERSION),
  title: z.optional(z.string()),
  refreshInterval: z.optional(z.number().check(z.gte(5))),
  layout: z.object({
    lg: layoutItems,
    md: z.optional(layoutItems),
    sm: z.optional(layoutItems),
    xs: z.optional(layoutItems),
    xxs: z.optional(layoutItems),
  }),
  widgets: z.array(
    z.looseObject({
      id: z.string().check(z.minLength(1)),
      type: z.string().check(z.minLength(1)),
      title: z.optional(z.string()),
      queries: z.array(
        z.object({
          slot: z.string().check(z.minLength(1)),
          dataSourceId: z.string().check(z.minLength(1)),
          params: z.optional(paramsSchema),
        }),
      ),
      options: z.optional(z.record(z.string(), jsonValueSchema)),
      refreshInterval: z.optional(z.number().check(z.gte(5))),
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

function widgetWarnings(dashboard: Dashboard, options: ValidateOptions): DashboardIssue[] {
  const warnings: DashboardIssue[] = [];
  const { widgetTypes, dataSources } = options;

  dashboard.widgets.forEach((widget, w) => {
    const at = `widgets[${w}]`;
    const queries = widget.queries;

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
 * Checks a dashboard of the current version. Errors mean it can't be rendered: invalid
 * structure or duplicate ids. Warnings describe widgets that will render in an error or
 * placeholder state, such as an unknown widget type, so one bad widget doesn't hide the rest.
 * Pass the registries to check types, data sources, slots and options too.
 */
export function validateDashboard(
  input: unknown,
  options: ValidateOptions = {},
): DashboardValidation {
  const parsed = dashboardSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        path: formatPath(issue.path) || '(root)',
        message: issue.message,
      })),
      warnings: [],
    };
  }
  const dashboard = parsed.data as Dashboard;

  const errors = duplicateIssues(
    dashboard.widgets.map((widget) => widget.id),
    'widgets',
    'widget id',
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
