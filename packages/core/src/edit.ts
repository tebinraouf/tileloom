import type { Breakpoint, Dashboard, LayoutItem } from './dashboard';
import { removeFromLayout } from './layout';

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
