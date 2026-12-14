import { useState } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { fn } from 'storybook/test';
import * as z from 'zod';
import {
  bind,
  bindVariable,
  defineDataSource,
  type Dashboard as DashboardJson,
  type ShapedResult,
} from '@tileloom/core';
import { dashboardQueries } from '@tileloom/core/queries';
import viteStarterCss from '../../../scripts/examples/vite-starter.css?raw';
import preview from '../../../.storybook/preview';
import { Dashboard } from './Dashboard';
import { defineWidgetType, type WidgetProps } from './widget-type';

// Sample data only. A real app's data sources call its own API.
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

const revenueOf = (region: unknown) => ({ value: region === 'eu' ? 48210 : 61930, unit: 'USD' });
const SIGNUPS = {
  columns: [
    { key: 'plan', label: 'Plan', type: 'string' as const },
    { key: 'count', label: 'Signups', type: 'number' as const },
  ],
  rows: [
    { plan: 'Starter', count: 412 },
    { plan: 'Team', count: 138 },
    { plan: 'Enterprise', count: 9 },
  ],
};

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: z.object({
    region: z.string().meta({ title: 'Region', description: 'A region code, like eu or us' }),
  }),
  async query({ region }, { signal }) {
    await wait(400, signal);
    return revenueOf(region);
  },
});

const signups = defineDataSource({
  id: 'signups',
  name: 'Signups',
  returns: 'table',
  async query(_, { signal }) {
    await wait(700, signal);
    return SIGNUPS;
  },
});

function Number({ data, options }: WidgetProps<{ prefix: string }>) {
  const result = data.value?.[0];
  if (result?.shape !== 'scalar') return null;
  return (
    <p className="tl:text-4xl tl:font-semibold">
      {options.prefix}
      {typeof result.data.value === 'number'
        ? result.data.value.toLocaleString('en-US')
        : result.data.value}
    </p>
  );
}

function Rows({ data }: WidgetProps) {
  const result = data.rows?.[0];
  if (result?.shape !== 'table') return null;
  return (
    <table className="tl:w-full tl:text-sm">
      <tbody>
        {result.data.rows.map((row, index) => (
          <tr key={index} className="tl:border-b tl:border-border">
            {result.data.columns.map((column) => (
              <td key={column.key} className="tl:py-1">
                {String(row[column.key])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const numberType = defineWidgetType({
  type: 'number',
  name: 'Number',
  description: 'One big number, like revenue or signups.',
  inputs: { value: { shapes: ['scalar'] } },
  optionsSchema: z.object({
    prefix: z
      .string()
      .default('')
      .meta({ title: 'Prefix', description: 'Shown before the number' }),
  }),
  defaultSize: { w: 4, h: 3 },
  component: Number,
});

const rowsType = defineWidgetType({
  type: 'rows',
  name: 'Rows',
  description: 'A plain table of rows.',
  inputs: { rows: { shapes: ['table'] } },
  component: Rows,
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales overview',
  layout: {
    lg: [
      { i: 'revenue', x: 0, y: 0, w: 4, h: 3 },
      { i: 'eu', x: 4, y: 0, w: 4, h: 3 },
      { i: 'signups', x: 8, y: 0, w: 4, h: 4 },
      { i: 'legacy', x: 0, y: 3, w: 4, h: 3 },
    ],
  },
  widgets: [
    {
      id: 'revenue',
      type: 'number',
      title: 'Revenue (current region)',
      options: { prefix: '$' },
      queries: [{ slot: 'value', dataSourceId: 'revenue', params: { region: bind('region') } }],
    },
    {
      id: 'eu',
      type: 'number',
      title: 'Revenue (EU)',
      options: { prefix: '$' },
      queries: [{ slot: 'value', dataSourceId: 'revenue', params: { region: 'eu' } }],
    },
    {
      id: 'signups',
      type: 'rows',
      title: 'Signups by plan',
      queries: [{ slot: 'rows', dataSourceId: 'signups' }],
    },
    { id: 'legacy', type: 'gauge', title: 'Old gauge widget', queries: [] },
  ],
};

const meta = preview.meta({
  title: 'Dashboard/View mode',
  component: Dashboard,
  args: {
    dashboard,
    widgetTypes: [numberType, rowsType],
    dataSources: [revenue, signups],
    context: { region: 'us' },
    contextSchema: z.object({ region: z.string().meta({ title: 'region' }) }),
  },
  parameters: {
    docs: {
      description: {
        component:
          'A dashboard rendered from saved JSON. The first tile binds `region` to the `context` prop, the last one uses a widget type that is not registered, so it shows a placeholder and is kept as is.',
      },
    },
  },
});

export const Default = meta.story({});

export const MissingContext = meta.story({
  args: { context: {} },
});

export const Empty = meta.story({
  args: { dashboard: { version: 2, layout: { lg: [] }, widgets: [] } },
});

/**
 * The query cache has every tile's data before the dashboard first renders, as it does when a
 * server fetched it or when a single-page app comes back to a dashboard it has shown before.
 * `dashboardQueries` from `@tileloom/core/queries` lists the keys to fill. No tile shows
 * "Loading", not even in the first frame, and nothing is requested while the data is fresh.
 */
export const DataReadyBeforeRender = meta.story({
  name: 'Data ready before render',
  render: function DataReadyStory(args) {
    const [queryClient] = useState(() => {
      const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
      // A server would run each query (`client.prefetchQuery(query)`). The sample data is at
      // hand here, so it goes straight in.
      for (const { queryKey, dataSourceId } of dashboardQueries(args.dashboard, args)) {
        const result: ShapedResult =
          dataSourceId === 'revenue'
            ? { shape: 'scalar', data: revenueOf(queryKey[2].region) }
            : { shape: 'table', data: SIGNUPS };
        client.setQueryData(queryKey, result);
      }
      return client;
    });
    return <Dashboard {...args} queryClient={queryClient} />;
  },
});

const orders = defineDataSource({
  id: 'orders',
  name: 'Orders',
  returns: 'scalar',
  paramsSchema: z.object({
    search: z.string(),
    minTotal: z.number().nullable(),
    region: z.string(),
    period: z.object({ from: z.string(), to: z.string() }).nullable(),
  }),
  async query({ search, minTotal, region, period }, { signal }) {
    await wait(500, signal);
    // Made-up arithmetic, so that every filter visibly changes the number.
    const days = period ? (Date.parse(period.to) - Date.parse(period.from)) / 86_400_000 + 1 : 365;
    const perDay = region === 'eu' ? 31 : 44;
    return { value: Math.round((days * perDay) / (1 + search.length + (minTotal ?? 0) / 100)) };
  },
});

const filtered: DashboardJson = {
  version: 2,
  title: 'Orders',
  variables: [
    { name: 'search', type: 'text', label: 'Search' },
    { name: 'minTotal', type: 'number', label: 'Minimum total' },
    {
      name: 'region',
      type: 'select',
      label: 'Region',
      default: 'eu',
      options: [
        { value: 'eu', label: 'Europe' },
        { value: 'us', label: 'United States' },
      ],
    },
    {
      name: 'compareRegion',
      type: 'select',
      label: 'Region to compare',
      options: [{ value: 'eu' }, { value: 'us' }],
    },
    {
      name: 'period',
      type: 'dateRange',
      label: 'Period',
      default: { from: '2026-11-01', to: '2026-11-30' },
    },
  ],
  layout: {
    lg: [
      { i: 'orders', x: 0, y: 0, w: 4, h: 3 },
      { i: 'revenue', x: 4, y: 0, w: 4, h: 3 },
      { i: 'compare', x: 8, y: 0, w: 4, h: 3 },
    ],
  },
  widgets: [
    {
      id: 'orders',
      type: 'number',
      title: 'Orders (every filter)',
      queries: [
        {
          slot: 'value',
          dataSourceId: 'orders',
          params: {
            search: bindVariable('search'),
            minTotal: bindVariable('minTotal', null),
            region: bindVariable('region'),
            period: bindVariable('period'),
          },
        },
      ],
    },
    {
      id: 'revenue',
      type: 'number',
      title: 'Revenue (Region)',
      options: { prefix: '$' },
      queries: [
        { slot: 'value', dataSourceId: 'revenue', params: { region: bindVariable('region') } },
      ],
    },
    {
      id: 'compare',
      type: 'number',
      title: 'Revenue (Region to compare)',
      options: { prefix: '$' },
      queries: [
        {
          slot: 'value',
          dataSourceId: 'revenue',
          params: { region: bindVariable('compareRegion') },
        },
      ],
    },
  ],
};

/**
 * The filter bar: one control for each of the dashboard's variables, of all four types. Typed
 * input applies after a short pause, on Enter or when focus leaves the field, and a select
 * applies at once. The third tile waits until Region to compare has a value, because that
 * variable has no default. Reset filters puts every variable back to its default.
 */
export const Variables = meta.story({
  args: {
    context: {},
    dataSources: [revenue, orders],
    dashboard: filtered,
    onVariablesChange: fn(),
  },
});

/**
 * `initialVariables` sets the starting values, as a host would after reading them from the URL.
 * Region starts on United States and Minimum total on 250. The period given here ends before it
 * starts, so it is ignored and Period keeps its default, and `plan` isn't a variable of this
 * dashboard, so it is ignored too.
 */
export const InitialVariables = meta.story({
  args: {
    context: {},
    dataSources: [revenue, orders],
    dashboard: filtered,
    initialVariables: {
      region: 'us',
      minTotal: 250,
      period: { from: '2026-12-31', to: '2026-12-01' },
      plan: 'team',
    },
    onVariablesChange: fn(),
  },
});

/**
 * The filter bar stays in place and keeps working in edit mode, so a widget can be checked
 * against other values while it is being arranged. Changing a filter isn't an edit: it adds no
 * undo step and nothing to what Save passes on.
 *
 * Edit "Revenue (Region)" to see how a param is bound to a filter: on the wizard's second step,
 * "Where Region comes from" lists the filters the param can read, and the Region filter is picked.
 */
export const VariablesWhileEditing = meta.story({
  args: {
    context: {},
    dataSources: [revenue, orders],
    dashboard: filtered,
    defaultMode: 'edit',
    onSave: fn(),
    onChange: fn(),
    onVariablesChange: fn(),
  },
});

/**
 * Edit filters in the toolbar opens a dialog where the author adds, changes and removes the
 * dashboard's filters. Saving the dialog is one edit: it shows up in the filter bar at once,
 * Undo takes it back, and the toolbar's Save hands the new `variables` to `onSave`.
 *
 * Search, Region and the other filters here are read by widgets, so their name and type are
 * fixed. Channel is read by none and can be changed freely. Pick Dropdown as a type to get the
 * Choices box: one choice per line, with the text viewers see after an equals sign.
 */
export const EditFilters = meta.story({
  args: {
    context: {},
    dataSources: [revenue, orders],
    dashboard: {
      ...filtered,
      variables: [...filtered.variables!, { name: 'channel', type: 'text', label: 'Channel' }],
    },
    defaultMode: 'edit',
    onSave: fn(),
    onChange: fn(),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Edit filters' }));
  },
});

/**
 * A dashboard without filters. The dialog says so and offers Add filter, and the filter bar
 * appears once the first filter is saved.
 */
export const EditFiltersEmpty = meta.story({
  args: {
    defaultMode: 'edit',
    onSave: fn(),
    onChange: fn(),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Edit filters' }));
  },
});

const pending = defineDataSource({
  id: 'pending',
  name: 'Never finishes',
  returns: 'scalar',
  query: (_, { signal }) => wait(60 * 60 * 1000, signal).then(() => ({ value: 0 })),
});

const failing = defineDataSource({
  id: 'failing',
  name: 'Fails',
  returns: 'scalar',
  async query(_, { signal }) {
    await wait(300, signal);
    throw new Error('HTTP 503: the reporting service is down');
  },
});

const empty = defineDataSource({
  id: 'empty',
  name: 'Empty',
  returns: 'scalar',
  query: async () => ({ value: null }),
});

/** Every state a tile can be in, side by side. */
export const TileStates = meta.story({
  args: {
    dataSources: [revenue, pending, failing, empty],
    context: {},
    dashboard: {
      version: 2,
      title: 'Tile states',
      layout: {
        lg: [
          { i: 'loading', x: 0, y: 0, w: 4, h: 3 },
          { i: 'error', x: 4, y: 0, w: 4, h: 3 },
          { i: 'empty', x: 8, y: 0, w: 4, h: 3 },
          { i: 'waiting', x: 0, y: 3, w: 4, h: 3 },
          { i: 'options', x: 4, y: 3, w: 4, h: 3 },
          { i: 'unknown', x: 8, y: 3, w: 4, h: 3 },
        ],
      },
      widgets: [
        {
          id: 'loading',
          type: 'number',
          title: 'Loading',
          queries: [{ slot: 'value', dataSourceId: 'pending' }],
        },
        {
          id: 'error',
          type: 'number',
          title: 'Error',
          queries: [{ slot: 'value', dataSourceId: 'failing' }],
        },
        {
          id: 'empty',
          type: 'number',
          title: 'Empty',
          queries: [{ slot: 'value', dataSourceId: 'empty' }],
        },
        {
          id: 'waiting',
          type: 'number',
          title: 'Waiting for context',
          queries: [{ slot: 'value', dataSourceId: 'revenue', params: { region: bind('region') } }],
        },
        {
          id: 'options',
          type: 'number',
          title: 'Invalid options',
          options: { prefix: 42 },
          queries: [{ slot: 'value', dataSourceId: 'empty' }],
        },
        { id: 'unknown', type: 'gauge', title: 'Unknown type', queries: [] },
      ],
    },
  },
});

/**
 * Press Edit, drag tiles by their handle, resize from the corner, remove, undo with Ctrl+Z, then
 * Save or Cancel. The gear button opens Dashboard settings, for the title and the auto-refresh
 * interval; this dashboard starts on one minute.
 */
export const Editable = meta.story({
  args: {
    dashboard: { ...dashboard, refreshInterval: 60 },
    onSave: fn(),
    onChange: fn(),
    onModeChange: fn(),
  },
  render: function EditableStory(args) {
    // Stands in for the host app: it stores what onSave receives and passes it back in.
    const [saved, setSaved] = useState(args.dashboard);
    return (
      <Dashboard
        {...args}
        dashboard={saved}
        onSave={(next) => {
          args.onSave?.(next);
          setSaved(next);
        }}
      />
    );
  },
});

/**
 * The page around the dashboard centers its text, as the Vite starter's `#root` does. tileloom's
 * own text still starts at the reading edge: titles, numbers, the toolbar, the wizard. Press Add
 * widget to see the wizard. A host that wants something else sets `text-align` on `.tl-root`.
 */
export const HostCentersText = meta.story({
  args: { defaultMode: 'edit', onSave: fn() },
  decorators: [
    (Story) => (
      <div style={{ textAlign: 'center' }}>
        <Story />
      </div>
    ),
  ],
});

/**
 * The same in a right-to-left page: text starts at the right edge, and the grid keeps its columns
 * left to right.
 */
export const HostCentersTextRtl = meta.story({
  args: { defaultMode: 'edit', onSave: fn() },
  decorators: [
    (Story) => (
      <div dir="rtl" style={{ textAlign: 'center' }}>
        <Story />
      </div>
    ),
  ],
});

/**
 * View mode in a right-to-left page whose direction comes from a wrapper's `dir`, with no `lang`.
 * Each tile reads right to left from the first paint, and the tiles sit where they do in a
 * left-to-right page, as react-grid-layout places them in edit mode (decision 197).
 */
export const RightToLeft = meta.story({
  decorators: [
    (Story) => (
      <div dir="rtl">
        <Story />
      </div>
    ),
  ],
});

/** A left-to-right part of an Arabic page: the tiles read left to right. */
export const RightToLeftLtrIsland = meta.story({
  decorators: [
    (Story) => (
      <div dir="rtl" lang="ar">
        <div dir="ltr">
          <Story />
        </div>
      </div>
    ),
  ],
});

/**
 * 1126px wide, as in the Vite starter, which puts the grid at its `md` size of 10 columns. The
 * layout is saved for 12 columns only, with two tiles of 4 and 8. Scaled down they take 3 and 7
 * columns, so the second tile ends level with the Edit button.
 */
export const MediumWidth = meta.story({
  args: {
    dashboard: {
      ...dashboard,
      layout: {
        lg: [
          { i: 'revenue', x: 0, y: 0, w: 4, h: 3 },
          { i: 'signups', x: 4, y: 0, w: 8, h: 4 },
        ],
      },
      widgets: dashboard.widgets.filter((widget) => ['revenue', 'signups'].includes(widget.id)),
    },
    onSave: fn(),
  },
  decorators: [
    (Story) => (
      <div style={{ width: 1126 }}>
        <Story />
      </div>
    ),
  ],
});

// The Vite starter's element rules (src/index.css of `npm create vite`), outside any layer as
// they are there: the same file the smoke tests add to a page. The host's button in the Host
// widget tile also gets a color here, so it's easy to tell apart.
const VITE_STARTER_RULES = `${viteStarterCss}
.host-btn { background-color: #c62828; color: white; border-radius: 0; }
`;

const hostWidgetType = defineWidgetType({
  type: 'host',
  name: 'Host widget',
  inputs: {},
  component: () => (
    <div>
      <h2>The host's heading</h2>
      <button type="button" className="host-btn rtl:text-right">
        The host's button
      </button>
    </div>
  ),
});

const withHostStyles = {
  args: {
    dashboard: {
      ...dashboard,
      layout: { lg: [...dashboard.layout.lg, { i: 'host', x: 4, y: 3, w: 4, h: 3 }] },
      widgets: [
        ...dashboard.widgets,
        { id: 'host', type: 'host', title: 'Host widget', queries: [] },
      ],
    },
    widgetTypes: [numberType, rowsType, hostWidgetType],
    defaultMode: 'edit' as const,
    onSave: fn(),
  },
};

/**
 * The page has the Vite starter's own rules for `h2`, `button`, `button:hover` and
 * `button:focus`, outside any cascade layer. tileloom's title, toolbar, tiles and wizard look as
 * they do without them: an 18px title level with the buttons, the usual button sizes and one
 * focus ring.
 * The Host widget tile is the host's own markup, so its heading and its `.host-btn` button keep
 * the page's styles. Press Add widget to see the wizard.
 */
export const HostElementStyles = meta.story({
  ...withHostStyles,
  decorators: [
    (Story) => (
      <>
        <style>{VITE_STARTER_RULES}</style>
        <Story />
      </>
    ),
  ],
});

/** The same in a right-to-left page. */
export const HostElementStylesRtl = meta.story({
  ...withHostStyles,
  decorators: [
    (Story) => (
      <div dir="rtl">
        <style>{VITE_STARTER_RULES}</style>
        <Story />
      </div>
    ),
  ],
});
