import type { Breakpoint, Dashboard, LayoutItem, WidgetInstance } from './dashboard';
import { addToLayout, removeFromLayout } from './layout';
import type { WidgetSize } from './widget-types';

/**
 * Stores a breakpoint's layout after the user moved or resized tiles. Editing `lg` changes the
 * main layout; editing any other size stores an override for that size (decision 21). Only the
 * position fields are kept, so extra properties from a grid library don't leak into the JSON.
 */
export function updateLayout(
  dashboard: Dashboard,
  breakpoint: Breakpoint,
  items: readonly LayoutItem[],
): Dashboard {
  const clean = items.map(({ i, x, y, w, h }) => ({ i, x, y, w, h }));
  return { ...dashboard, layout: { ...dashboard.layout, [breakpoint]: clean } };
}

/** Removes a widget and its place in every stored layout. */
export function removeWidget(dashboard: Dashboard, id: string): Dashboard {
  return {
    ...dashboard,
    widgets: dashboard.widgets.filter((widget) => widget.id !== id),
    layout: removeFromLayout(dashboard.layout, id),
  };
}

/** An id not yet used by any widget in the dashboard: the type name, then a number. */
export function nextWidgetId(dashboard: Dashboard, type: string): string {
  const base = type.replace(/[^\w-]+/g, '-') || 'widget';
  const taken = new Set(dashboard.widgets.map((widget) => widget.id));
  let n = 1;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/**
 * Adds a widget and places it in the first free spot of every stored layout. The widget gets a
 * fresh id from `nextWidgetId` unless it brings one that isn't taken.
 */
export function addWidget(
  dashboard: Dashboard,
  widget: Omit<WidgetInstance, 'id'> & { id?: string },
  size?: WidgetSize,
): Dashboard {
  const taken = widget.id && dashboard.widgets.some((existing) => existing.id === widget.id);
  const id = widget.id && !taken ? widget.id : nextWidgetId(dashboard, widget.type);
  return {
    ...dashboard,
    widgets: [...dashboard.widgets, { ...widget, id }],
    layout: addToLayout(dashboard.layout, id, size),
  };
}

/**
 * Swaps a widget for a new version of it. The id and its place in every layout stay the same,
 * so the tile keeps its position. Returns the dashboard unchanged when no widget has that id.
 */
export function replaceWidget(
  dashboard: Dashboard,
  id: string,
  widget: Omit<WidgetInstance, 'id'>,
): Dashboard {
  if (!dashboard.widgets.some((existing) => existing.id === id)) return dashboard;
  return {
    ...dashboard,
    widgets: dashboard.widgets.map((existing) =>
      existing.id === id ? { ...widget, id } : existing,
    ),
  };
}

/** The dashboard-wide settings an editor can change. */
export type DashboardSettings = Pick<Dashboard, 'title' | 'refreshInterval'>;

/**
 * Sets the dashboard's title and refresh interval. A key that is present replaces the field;
 * `undefined`, or a title that is empty after trimming, removes it. A key that is absent leaves
 * the field alone. Everything else, including fields tileloom doesn't know, is kept.
 */
export function updateDashboardSettings(
  dashboard: Dashboard,
  settings: DashboardSettings,
): Dashboard {
  const next = { ...dashboard };
  if (Object.hasOwn(settings, 'title')) {
    const title = settings.title?.trim();
    // Deleted, so the key doesn't linger as `title: undefined`.
    if (title) next.title = title;
    else delete next.title;
  }
  if (Object.hasOwn(settings, 'refreshInterval')) {
    if (settings.refreshInterval === undefined) delete next.refreshInterval;
    else next.refreshInterval = settings.refreshInterval;
  }
  return next;
}
