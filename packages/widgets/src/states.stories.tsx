import { Dashboard, defineDataSource, type DashboardJson, type ResultShape } from '@tileloom/react';
import preview from '../../../.storybook/preview';
import { bar } from './bar';
import { kpi } from './kpi';
import { line } from './line';
import { list } from './list';
import { table } from './table';

// Every built-in widget in each state its tile can be in. The tile draws these states the same
// way for every widget type; these stories check that each widget's tile looks right in them.

type State = 'loading' | 'error' | 'empty';

const emptyResult = {
  scalar: { value: null },
  series: { x: { type: 'date' as const }, series: [] },
  table: { columns: [{ key: 'name', type: 'string' as const }], rows: [] },
};

function sourceFor(shape: ResultShape, state: State) {
  return defineDataSource({
    id: `${shape}-${state}`,
    name: `${shape} (${state})`,
    returns: shape,
    query: async () => {
      if (state === 'loading') return new Promise<never>(() => {});
      if (state === 'error') throw new Error('The service is unavailable. Try again later.');
      return emptyResult[shape];
    },
  });
}

const widgets = [
  { type: 'kpi', title: 'KPI', slot: 'value', shape: 'scalar' as const, w: 3, h: 3 },
  { type: 'line', title: 'Line chart', slot: 'primary', shape: 'series' as const, w: 5, h: 3 },
  { type: 'bar', title: 'Bar chart', slot: 'primary', shape: 'series' as const, w: 4, h: 3 },
  { type: 'table', title: 'Table', slot: 'rows', shape: 'table' as const, w: 6, h: 3 },
  { type: 'list', title: 'List', slot: 'items', shape: 'table' as const, w: 6, h: 3 },
];

function dashboardFor(state: State): DashboardJson {
  let x = 0;
  let y = 0;
  const layout = widgets.map((widget) => {
    if (x + widget.w > 12) {
      x = 0;
      y += widget.h;
    }
    const item = { i: widget.type, x, y, w: widget.w, h: widget.h };
    x += widget.w;
    return item;
  });
  return {
    version: 2,
    title: `Every widget, ${state}`,
    layout: { lg: layout },
    widgets: widgets.map((widget) => ({
      id: widget.type,
      type: widget.type,
      title: widget.title,
      queries: [{ slot: widget.slot, dataSourceId: `${widget.shape}-${state}` }],
    })),
  };
}

const shapes: ResultShape[] = ['scalar', 'series', 'table'];

const meta = preview.meta({
  title: 'Widgets/States',
  component: Dashboard,
  args: {
    widgetTypes: [kpi, line, bar, table, list],
    canEdit: false,
  },
  parameters: {
    docs: {
      description: {
        component:
          'All five built-in widgets while their data loads, when the data source fails, and when it returns nothing. A failed tile shows the error message and a Try again button. The Error story takes a few seconds to show it, because TanStack Query retries a failed query three times first.',
      },
    },
  },
});

export default meta;

export const Loading = meta.story({
  args: {
    dashboard: dashboardFor('loading'),
    dataSources: shapes.map((shape) => sourceFor(shape, 'loading')),
  },
});

export const Failed = meta.story({
  name: 'Error',
  args: {
    dashboard: dashboardFor('error'),
    dataSources: shapes.map((shape) => sourceFor(shape, 'error')),
  },
});

export const Empty = meta.story({
  args: {
    dashboard: dashboardFor('empty'),
    dataSources: shapes.map((shape) => sourceFor(shape, 'empty')),
  },
});
