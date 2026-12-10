import { describe, expect, it } from 'vitest';
import type { Dashboard } from './dashboard';
import {
  addWidget,
  nextWidgetId,
  removeWidget,
  replaceWidget,
  updateDashboardSettings,
  updateLayout,
} from './edit';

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

describe('replaceWidget', () => {
  it('swaps the widget and keeps its id and layout', () => {
    const next = replaceWidget(dashboard, 'b', { type: 'table', title: 'Orders', queries: [] });
    expect(next.widgets[1]).toEqual({ id: 'b', type: 'table', title: 'Orders', queries: [] });
    expect(next.widgets[0]).toBe(dashboard.widgets[0]);
    expect(next.layout).toBe(dashboard.layout);
    expect(dashboard.widgets[1]!.type).toBe('kpi');
  });

  it('returns the dashboard unchanged for an unknown id', () => {
    expect(replaceWidget(dashboard, 'missing', { type: 'kpi', queries: [] })).toBe(dashboard);
  });
});

describe('addWidget', () => {
  it('gives the widget a free id and places it in every stored layout', () => {
    const next = addWidget(dashboard, { type: 'kpi', title: 'New', queries: [] }, { w: 4, h: 2 });
    expect(next.widgets.at(-1)).toEqual({ id: 'kpi-1', type: 'kpi', title: 'New', queries: [] });
    expect(next.layout.lg.at(-1)).toEqual({ i: 'kpi-1', x: 0, y: 2, w: 4, h: 2 });
    expect(next.layout.sm!.at(-1)).toEqual({ i: 'kpi-1', x: 0, y: 4, w: 4, h: 2 });
    expect(dashboard.widgets).toHaveLength(2);
  });

  it('keeps a given id unless it is taken', () => {
    expect(addWidget(dashboard, { id: 'mine', type: 'kpi', queries: [] }).widgets.at(-1)!.id).toBe(
      'mine',
    );
    expect(addWidget(dashboard, { id: 'a', type: 'kpi', queries: [] }).widgets.at(-1)!.id).toBe(
      'kpi-1',
    );
  });
});

describe('nextWidgetId', () => {
  it('counts up past ids in use and cleans the type name', () => {
    const taken = addWidget(dashboard, { type: 'kpi', queries: [] });
    expect(nextWidgetId(taken, 'kpi')).toBe('kpi-2');
    expect(nextWidgetId(dashboard, 'my chart/line')).toBe('my-chart-line-1');
    expect(nextWidgetId(dashboard, '')).toBe('widget-1');
  });
});

describe('updateDashboardSettings', () => {
  const titled = { ...dashboard, title: 'Sales', refreshInterval: 60, appMeta: { owner: 'ops' } };

  it('sets the title and the refresh interval', () => {
    const next = updateDashboardSettings(dashboard, {
      title: '  Store overview ',
      refreshInterval: 30,
    });
    expect(next).toEqual({ ...dashboard, title: 'Store overview', refreshInterval: 30 });
    expect(dashboard).not.toHaveProperty('title');
  });

  it('keeps widgets, layout and fields it does not know', () => {
    const next = updateDashboardSettings(titled, { title: 'Q3 review' });
    expect(next).toEqual({ ...titled, title: 'Q3 review' });
    expect(next.widgets).toBe(titled.widgets);
    expect(next.layout).toBe(titled.layout);
  });

  it.each(['', '   ', undefined])('removes the title key for %j', (title) => {
    const next = updateDashboardSettings(titled, { title });
    expect(Object.hasOwn(next, 'title')).toBe(false);
    expect(next.refreshInterval).toBe(60);
  });

  it('removes the refresh interval key when it is undefined', () => {
    const next = updateDashboardSettings(titled, { refreshInterval: undefined });
    expect(Object.hasOwn(next, 'refreshInterval')).toBe(false);
    expect(next.title).toBe('Sales');
  });

  it('leaves absent keys alone', () => {
    const next = updateDashboardSettings(titled, {});
    expect(next).toEqual(titled);
    expect(next).not.toBe(titled);
  });

  it('ignores keys that settings only inherits', () => {
    const inherited = Object.create({ title: 'From the prototype', refreshInterval: 5 }) as object;
    expect(updateDashboardSettings(titled, inherited)).toEqual(titled);
  });
});
