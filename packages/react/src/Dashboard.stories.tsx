import { useState } from 'react';
import { fn } from 'storybook/test';
import * as z from 'zod';
import {
  bind,
  bindVariable,
  defineDataSource,
  type Dashboard as DashboardJson,
} from '@tileloom/core';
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

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: z.object({
    region: z.string().meta({ title: 'Region', description: 'A region code, like eu or us' }),
  }),
  async query({ region }, { signal }) {
    await wait(400, signal);
    return { value: region === 'eu' ? 48210 : 61930, unit: 'USD' };
  },
});

const signups = defineDataSource({
  id: 'signups',
  name: 'Signups',
  returns: 'table',
  async query(_, { signal }) {
    await wait(700, signal);
    return {
      columns: [
        { key: 'plan', label: 'Plan', type: 'string' },
        { key: 'count', label: 'Signups', type: 'number' },
      ],
      rows: [
        { plan: 'Starter', count: 412 },
        { plan: 'Team', count: 138 },
        { plan: 'Enterprise', count: 9 },
      ],
    };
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
 * Params bound to dashboard variables with `$var`. There is no filter bar yet, so each variable
 * has its declared default: the first tile loads the EU figure, and the second waits because
 * its variable has no default.
 */
export const Variables = meta.story({
  args: {
    context: {},
    dashboard: {
      version: 2,
      title: 'Variables',
      variables: [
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
      ],
      layout: {
        lg: [
          { i: 'revenue', x: 0, y: 0, w: 4, h: 3 },
          { i: 'compare', x: 4, y: 0, w: 4, h: 3 },
        ],
      },
      widgets: [
        {
          id: 'revenue',
          type: 'number',
          title: 'Revenue (Region variable)',
          options: { prefix: '$' },
          queries: [
            { slot: 'value', dataSourceId: 'revenue', params: { region: bindVariable('region') } },
          ],
        },
        {
          id: 'compare',
          type: 'number',
          title: 'Revenue (no value yet)',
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
    },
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
