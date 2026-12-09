import { describe, expect, it } from 'vitest';
import type { Dashboard } from './dashboard';
import { removeWidget, updateLayout } from './edit';

const dashboard: Dashboard = {
  version: 1,
  layout: {
    lg: [
      { i: 'a', x: 0, y: 0, w: 6, h: 2 },
      { i: 'b', x: 6, y: 0, w: 6, h: 2 },
    ],
    sm: [
      { i: 'a', x: 0, y: 0, w: 6, h: 2 },
      { i: 'b', x: 0, y: 2, w: 6, h: 2 },
    ],
  },
  widgets: [
    { id: 'a', type: 'kpi', queries: [] },
    { id: 'b', type: 'kpi', queries: [] },
  ],
};

describe('updateLayout', () => {
  it('replaces the lg layout and keeps only position fields', () => {
    const moved = [{ i: 'a', x: 6, y: 0, w: 6, h: 2, moved: true, static: false }];
    const next = updateLayout(dashboard, 'lg', moved);
    expect(next.layout.lg).toEqual([{ i: 'a', x: 6, y: 0, w: 6, h: 2 }]);
    expect(next.layout.sm).toBe(dashboard.layout.sm);
    expect(dashboard.layout.lg[0]!.x).toBe(0);
  });

  it('stores an override for a smaller breakpoint', () => {
    const next = updateLayout(dashboard, 'xs', [{ i: 'a', x: 0, y: 0, w: 4, h: 3 }]);
    expect(next.layout.xs).toEqual([{ i: 'a', x: 0, y: 0, w: 4, h: 3 }]);
    expect(next.layout.lg).toBe(dashboard.layout.lg);
  });
});

describe('removeWidget', () => {
  it('removes the widget and its layout items everywhere', () => {
    const next = removeWidget(dashboard, 'a');
    expect(next.widgets.map((widget) => widget.id)).toEqual(['b']);
    expect(next.layout.lg.map((item) => item.i)).toEqual(['b']);
    expect(next.layout.sm?.map((item) => item.i)).toEqual(['b']);
    expect(dashboard.widgets).toHaveLength(2);
  });
});
