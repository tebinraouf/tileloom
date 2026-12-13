import { cloneLayout, moveElement, verticalCompactor } from 'react-grid-layout';
import type { LayoutItem, WidgetInstance, WidgetSize } from '@tileloom/core';
import type { Labels } from './labels';

export interface Nudge {
  /** Columns and rows to move by. */
  dx?: number;
  dy?: number;
  /** Columns and rows to grow (or shrink, when negative) by. */
  dw?: number;
  dh?: number;
}

/** An arrow key pressed on a tile's move handle, and whether Shift was held (which resizes). */
export type NudgeKey = readonly [key: string, resize: boolean];

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * Moves or resizes a tile for an arrow key, and says what happened. Returns the new layout and
 * the announcement, or `null` for a key that isn't an arrow or a tile that can't go any further.
 * It lives here, in the wizard's chunk, so the initial load doesn't carry it (decision 14).
 */
export function nudgeByKey(
  items: readonly LayoutItem[],
  widget: WidgetInstance,
  [key, resize]: NudgeKey,
  cols: number,
  type: { name: string; minSize?: WidgetSize } | undefined,
  labels: Pick<Labels, 'widgetMoved' | 'widgetResized'>,
): [LayoutItem[], string] | null {
  const arrow = Object.hasOwn(ARROWS, key) ? ARROWS[key] : undefined;
  if (!arrow) return null;
  const [x, y] = arrow;
  const next = nudgeLayout(
    items,
    widget.id,
    resize ? { dw: x, dh: y } : { dx: x, dy: y },
    cols,
    type?.minSize,
  );
  if (!next) return null;
  const item = next.find((entry) => entry.i === widget.id)!;
  const title = widget.title ?? type?.name ?? widget.type;
  return [
    next,
    resize
      ? labels.widgetResized(title, item.w, item.h)
      : labels.widgetMoved(title, item.x + 1, item.y + 1),
  ];
}

/**
 * Moves or resizes one tile by whole grid cells, the keyboard counterpart of dragging. Other
 * tiles get out of the way and the grid compacts upward, exactly as react-grid-layout does for
 * a mouse drag. Returns the new layout, or `null` when the tile can't go any further.
 */
export function nudgeLayout(
  items: readonly LayoutItem[],
  id: string,
  nudge: Nudge,
  cols: number,
  minSize: WidgetSize = { w: 1, h: 1 },
): LayoutItem[] | null {
  const source = items.map((item) => ({ ...item }));
  const original = source.find((entry) => entry.i === id);
  if (!original) return null;
  const same = (a: LayoutItem, b: LayoutItem) =>
    a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

  // With vertical compaction, a tile moved down one row floats straight back up when the tile
  // below rises into the gap. A mouse drag slides past it, so the keyboard keeps stepping down
  // (up to the bottom of the grid) until the layout really changes.
  const bottom = Math.max(...source.map((entry) => entry.y + entry.h));
  const steps = nudge.dy && nudge.dy > 0 ? Math.max(bottom - original.y, 1) : 1;
  for (let step = 1; step <= steps; step++) {
    const result = attempt(
      source,
      id,
      { ...nudge, dy: nudge.dy && nudge.dy > 0 ? step : nudge.dy },
      cols,
      minSize,
    );
    const after = result.find((entry) => entry.i === id)!;
    if (!same(after, original)) return result;
  }
  return null;
}

function attempt(
  items: readonly LayoutItem[],
  id: string,
  nudge: Nudge,
  cols: number,
  minSize: WidgetSize,
): LayoutItem[] {
  const layout = cloneLayout(items.map((item) => ({ ...item })));
  const item = layout.find((entry) => entry.i === id)!;
  let next = layout;
  if (nudge.dw || nudge.dh) {
    const mutable = item as { w: number; h: number };
    mutable.w = Math.min(
      Math.max(item.w + (nudge.dw ?? 0), Math.min(minSize.w, cols)),
      cols - item.x,
    );
    mutable.h = Math.max(item.h + (nudge.dh ?? 0), minSize.h, 1);
  }
  if (nudge.dx || nudge.dy) {
    const x = Math.min(Math.max(item.x + (nudge.dx ?? 0), 0), cols - item.w);
    const y = Math.max(item.y + (nudge.dy ?? 0), 0);
    next = moveElement(layout, item, x, y, true, false, 'vertical', cols);
  }
  return verticalCompactor.compact(next, cols).map(({ i, x, y, w, h }) => ({ i, x, y, w, h }));
}
