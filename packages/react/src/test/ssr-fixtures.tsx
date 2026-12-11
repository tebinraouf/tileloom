import { QueryClient } from '@tanstack/react-query';
import { vi } from 'vitest';
import * as z from 'zod';
import {
  bind,
  bindVariable,
  defineDataSource,
  type Dashboard as DashboardJson,
  type DashboardVariable,
} from '@tileloom/core';
import { defineAction } from '@tileloom/core/actions';
import { dashboardQueries, type DashboardQuery } from '@tileloom/core/queries';
import type { DashboardProps } from '../Dashboard';
import { formWidget } from '../form-widget';
import { defineWidgetType, type WidgetProps } from '../widget-type';

// The dashboards the server-rendering tests share: one per state a server can be asked to draw.

function Kpi({ data, options }: WidgetProps<{ prefix: string }>) {
  const result = data.primary?.[0];
  return (
    <p>
      {options.prefix}
      {result?.shape === 'scalar' ? String(result.data.value) : 'none'}
    </p>
  );
}

const kpi = defineWidgetType({
  type: 'kpi',
  name: 'KPI',
  inputs: { primary: { shapes: ['scalar'] } },
  optionsSchema: z.object({ prefix: z.string().default('$') }),
  component: Kpi,
});

const variables: DashboardVariable[] = [
  { name: 'search', type: 'text', label: 'Search' },
  { name: 'limit', type: 'number', label: 'Limit', default: 10 },
  {
    name: 'region',
    type: 'select',
    label: 'Region',
    default: 'north',
    options: [{ value: 'north', label: 'North' }, { value: 'south' }],
  },
  { name: 'period', type: 'dateRange', label: 'Period' },
];

const revenueTile = {
  id: 'revenue',
  type: 'kpi',
  title: 'Revenue',
  queries: [{ slot: 'primary', dataSourceId: 'revenue', params: { storeId: 'a' } }],
};
const ordersTile = {
  id: 'orders',
  type: 'kpi',
  title: 'Orders',
  queries: [{ slot: 'primary', dataSourceId: 'orders', params: { region: 'north' } }],
};
const ordersByRegion = {
  ...ordersTile,
  queries: [
    { slot: 'primary', dataSourceId: 'orders', params: { region: bindVariable('region') } },
  ],
};

/** `lg` is not packed on purpose: Orders starts two rows lower than it will be drawn. */
function dashboardWith(
  widgets: DashboardJson['widgets'],
  extra: Partial<DashboardJson> = {},
): DashboardJson {
  return {
    version: 2,
    title: 'Sales',
    layout: {
      lg: widgets.map((widget, index) => ({
        i: widget.id,
        x: index * 4,
        y: index * 2,
        w: 4,
        h: 3,
      })),
    },
    widgets,
    ...extra,
  };
}

export interface ServerCase {
  name: string;
  props: Partial<DashboardProps> & { dashboard: DashboardJson };
  /** Tile titles in the server's HTML, in order. */
  tiles?: string[];
  /** Text the server's HTML has. */
  text: string[];
  /** Accessible names of the buttons in the server's HTML, in order. */
  buttons?: string[];
  /** Text that is there once the data has loaded in the browser. */
  loaded?: string[];
}

export const cases: ServerCase[] = [
  {
    name: 'view mode',
    props: { dashboard: dashboardWith([revenueTile, ordersTile]) },
    tiles: ['Revenue', 'Orders'],
    text: ['Sales', 'Loading'],
    buttons: ['Edit'],
    loaded: ['$100', '$7'],
  },
  {
    name: 'view mode without the Edit button',
    props: { dashboard: dashboardWith([revenueTile]), canEdit: false },
    tiles: ['Revenue'],
    text: ['Sales', 'Loading'],
    buttons: [],
    loaded: ['$100'],
  },
  {
    name: 'no toolbar at all',
    props: { dashboard: dashboardWith([revenueTile], { title: undefined }), canEdit: false },
    tiles: ['Revenue'],
    text: ['Loading'],
    buttons: [],
    loaded: ['$100'],
  },
  {
    name: 'edit mode from defaultMode',
    props: { dashboard: dashboardWith([revenueTile, ordersTile]), defaultMode: 'edit' },
    tiles: ['Revenue', 'Orders'],
    text: ['Loading', 'Use the arrow keys to move. Hold Shift and use the arrow keys to resize.'],
    buttons: ['Undo', 'Redo', 'Add widget', 'Edit filters', 'Dashboard settings', 'Cancel', 'Save'],
    loaded: ['$100', '$7'],
  },
  {
    name: 'edit mode from a controlled mode',
    props: { dashboard: dashboardWith([revenueTile]), mode: 'edit' },
    tiles: ['Revenue'],
    text: ['Loading'],
    buttons: ['Undo', 'Redo', 'Add widget', 'Edit filters', 'Dashboard settings', 'Cancel', 'Save'],
    loaded: ['$100'],
  },
  {
    name: 'an empty dashboard',
    props: { dashboard: dashboardWith([]) },
    tiles: [],
    text: ['This dashboard has no widgets yet.'],
    buttons: ['Edit'],
  },
  {
    name: 'filters, with starting values from the host',
    props: {
      dashboard: dashboardWith([revenueTile, ordersByRegion], { variables }),
      // `limit` doesn't fit its variable and `nope` isn't declared: both are ignored.
      initialVariables: { search: 'tea', region: 'south', limit: 'ten', nope: 1 } as never,
    },
    tiles: ['Revenue', 'Orders'],
    text: ['Search', 'Limit', 'Region', 'Period', 'Loading'],
    buttons: ['Edit', 'Reset filters'],
    loaded: ['$100', '$9'],
  },
  {
    name: "a dashboard that can't be loaded",
    props: { dashboard: { ...dashboardWith([revenueTile]), layout: 'nowhere' } as never },
    text: ["This dashboard couldn't be loaded.", 'layout'],
    buttons: [],
  },
  {
    name: 'a widget type that is not registered',
    props: {
      dashboard: dashboardWith([{ id: 'gauge', type: 'gauge', title: 'Speed', queries: [] }]),
    },
    tiles: ['Speed'],
    text: ["This widget's type \"gauge\" isn't available. It's kept as is when you save."],
    buttons: ['Edit'],
  },
  {
    name: 'a tile waiting for context and for a filter',
    props: {
      dashboard: dashboardWith(
        [
          {
            id: 'store',
            type: 'kpi',
            title: 'Store',
            queries: [
              { slot: 'primary', dataSourceId: 'revenue', params: { storeId: bind('storeId') } },
            ],
          },
          {
            id: 'found',
            type: 'kpi',
            title: 'Found',
            queries: [
              {
                slot: 'primary',
                dataSourceId: 'orders',
                params: { region: bindVariable('search') },
              },
            ],
          },
        ],
        { variables: [{ name: 'search', type: 'number', label: 'Search' }] },
      ),
    },
    tiles: ['Store', 'Found'],
    text: ['Waiting for storeId', 'Waiting for Search'],
    buttons: ['Edit', 'Reset filters'],
  },
  {
    name: 'a widget whose settings are not valid',
    props: { dashboard: dashboardWith([{ ...revenueTile, options: { prefix: 5 } }]) },
    tiles: ['Revenue'],
    text: ["This widget's settings aren't valid. Edit the widget to fix them."],
    buttons: ['Edit'],
  },
  {
    name: 'a data source that is not registered',
    props: {
      dashboard: dashboardWith([
        {
          id: 'gone',
          type: 'kpi',
          title: 'Gone',
          queries: [{ slot: 'primary', dataSourceId: 'gone' }],
        },
      ]),
    },
    tiles: ['Gone'],
    // The error and its "Try again" button come once the dashboard has measured itself.
    text: ['Loading'],
    buttons: ['Edit'],
    loaded: ["Couldn't load this widget.", 'The data source "gone" isn\'t registered.'],
  },
  {
    name: 'a form tile',
    props: {
      dashboard: dashboardWith([
        revenueTile,
        {
          id: 'form',
          type: 'form',
          title: 'New order',
          queries: [],
          options: { action: 'create-order' },
        },
      ]),
    },
    tiles: ['Revenue', 'New order'],
    text: ['Loading'],
    buttons: ['Edit'],
    loaded: ['$100', 'Product', 'Create order'],
  },
];

/** Fresh data sources and an action, with spies, and the props every case is rendered with. */
export function fixtures() {
  const revenue = vi.fn(async ({ storeId }: { storeId: string }) => ({
    value: storeId === 'a' ? 100 : 200,
  }));
  const orders = vi.fn(async ({ region }: { region: string }) => ({
    value: region === 'north' ? 7 : 9,
  }));
  const run = vi.fn(async () => null);
  const spies = { revenue, orders, run };
  const base = {
    widgetTypes: [kpi, formWidget],
    dataSources: [
      defineDataSource({
        id: 'revenue',
        name: 'Revenue',
        returns: 'scalar',
        paramsSchema: z.object({ storeId: z.string() }),
        query: revenue,
      }),
      defineDataSource({
        id: 'orders',
        name: 'Orders',
        returns: 'scalar',
        paramsSchema: z.object({ region: z.string() }),
        query: orders,
      }),
    ],
    actions: [
      defineAction({
        id: 'create-order',
        name: 'Create order',
        inputSchema: z.object({ product: z.string().min(1).meta({ title: 'Product' }) }),
        run,
      }),
    ],
  } satisfies Partial<DashboardProps>;
  return { base, spies };
}

/**
 * What a server does before it renders: runs the dashboard's queries, or those `only` picks,
 * into a new client. It uses data sources of its own, so the spies of the page's stay clean.
 */
export async function prefetch(
  props: ServerCase['props'],
  only: (query: DashboardQuery) => boolean = () => true,
  queryClient = new QueryClient(),
): Promise<QueryClient> {
  const queries = dashboardQueries(props.dashboard, {
    dataSources: fixtures().base.dataSources,
    context: props.context,
    initialVariables: props.initialVariables,
  });
  await Promise.all(queries.filter(only).map((query) => queryClient.prefetchQuery(query)));
  return queryClient;
}
