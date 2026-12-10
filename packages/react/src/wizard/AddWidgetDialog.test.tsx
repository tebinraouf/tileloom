import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import * as z from 'zod';
import {
  bind,
  bindVariable,
  defineDataSource,
  type Dashboard as DashboardJson,
} from '@tileloom/core';
import { Dashboard, type DashboardProps } from '../Dashboard';
import { defineWidgetType } from '../widget-type';

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: z.object({
    storeId: z.string().meta({ title: 'Store' }),
    region: z.enum(['eu', 'us']).default('eu'),
  }),
  query: async () => ({ value: 1 }),
});

const visits = defineDataSource({
  id: 'visits',
  name: 'Visits',
  returns: 'series',
  query: async () => ({ x: { type: 'number' as const }, series: [] }),
});

const kpi = defineWidgetType({
  type: 'kpi',
  name: 'KPI',
  description: 'One number',
  inputs: { primary: { shapes: ['scalar'] } },
  optionsSchema: z.object({
    prefix: z.string().default('$'),
    decimals: z.int().min(0).max(4).optional(),
  }),
  defaultSize: { w: 3, h: 2 },
  component: () => <p>kpi</p>,
});

const chart = defineWidgetType({
  type: 'chart',
  name: 'Chart',
  inputs: {
    primary: { label: 'Lines', shapes: ['series'] },
    compare: { label: 'Comparison', shapes: ['series'], required: false },
    table: { label: 'Table', shapes: ['table'], required: false },
  },
  component: () => <p>chart</p>,
});

const empty: DashboardJson = { version: 1, title: 'Sales', layout: { lg: [] }, widgets: [] };

function renderEditor(props: Partial<DashboardProps> = {}) {
  const onChange = vi.fn();
  render(
    <Dashboard
      dashboard={empty}
      widgetTypes={[kpi, chart]}
      dataSources={[revenue, visits]}
      defaultMode="edit"
      onChange={onChange}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      {...props}
    />,
  );
  return { onChange, user: userEvent.setup() };
}

describe('the add-widget wizard', () => {
  it('walks through type, data and settings, then adds and focuses the widget', async () => {
    const { onChange, user } = renderEditor();
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    await screen.findByRole('dialog');
    const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
    expect(dialog).toHaveTextContent('Step 1 of 3: Choose a widget');

    // Nothing chosen yet.
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Required');
    await user.click(within(dialog).getByRole('radio', { name: /KPI/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    // The only scalar source is picked already; its required param still needs a value.
    expect(within(dialog).getByText('Step 2 of 3: Choose its data')).toHaveFocus();
    expect(within(dialog).getByRole('combobox', { name: 'Data for primary' })).toHaveValue(
      'revenue',
    );
    expect(within(dialog).getByRole('combobox', { name: 'region' })).toHaveValue('eu');
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(within(dialog).getByRole('textbox', { name: 'Store' })).toHaveAccessibleDescription(
      'Required',
    );
    await user.type(within(dialog).getByRole('textbox', { name: 'Store' }), 'a');
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    expect(within(dialog).getByText('Step 3 of 3: Settings')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'prefix' })).toHaveValue('$');
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Store A');
    const decimals = within(dialog).getByRole('spinbutton', { name: 'decimals' });
    await user.type(decimals, '9');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(decimals).toHaveAccessibleDescription('Must be at most 4');
    await user.clear(decimals);
    await user.type(decimals, '2');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onChange.mock.lastCall![0].widgets).toEqual([
      {
        id: 'kpi-1',
        type: 'kpi',
        title: 'Store A',
        queries: [
          { slot: 'primary', dataSourceId: 'revenue', params: { storeId: 'a', region: 'eu' } },
        ],
        options: { prefix: '$', decimals: 2 },
      },
    ]);
    expect(onChange.mock.lastCall![0].layout.lg).toEqual([{ i: 'kpi-1', x: 0, y: 0, w: 3, h: 2 }]);
    expect(screen.getByRole('article', { name: 'Store A' })).toBeInTheDocument();
    expect(screen.getByText('Added Store A')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move Store A' })).toHaveFocus();
  });

  it('handles optional slots and slots no data source can fill', async () => {
    const { onChange, user } = renderEditor();
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    await screen.findByRole('dialog');
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Chart' }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    expect(within(dialog).getByRole('combobox', { name: 'Data for Lines' })).toHaveValue('visits');
    const compare = within(dialog).getByRole('combobox', { name: 'Data for Comparison' });
    expect(compare).toHaveValue('');
    expect(within(compare).getByRole('option', { name: 'None' })).toBeInTheDocument();
    expect(within(dialog).getByText('No data source returns table data.')).toBeInTheDocument();

    // Back keeps the choice made on the first step.
    await user.click(within(dialog).getByRole('button', { name: 'Back' }));
    expect(within(dialog).getByRole('radio', { name: 'Chart' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Data for Comparison' }),
      'visits',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    expect(onChange.mock.lastCall![0].widgets).toEqual([
      {
        id: 'chart-1',
        type: 'chart',
        queries: [
          { slot: 'primary', dataSourceId: 'visits' },
          { slot: 'compare', dataSourceId: 'visits' },
        ],
      },
    ]);
    expect(screen.getByText('Added Chart')).toBeInTheDocument();
  });

  it('adds nothing when cancelled, and starts over when opened again', async () => {
    const { onChange, user } = renderEditor();
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    await screen.findByRole('dialog');
    await user.click(screen.getByRole('radio', { name: /KPI/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    await screen.findByRole('dialog');
    expect(screen.getByRole('radio', { name: /KPI/ })).not.toBeChecked();
  });

  it('reports schema rules the form cannot check itself', async () => {
    const strict = defineWidgetType({
      type: 'strict',
      name: 'Strict',
      inputs: { primary: { shapes: ['scalar'] } },
      optionsSchema: z.object({
        code: z.string().regex(/^[A-Z]+$/, 'Use capital letters'),
        tags: z.array(z.string()).default([]),
      }),
      component: () => null,
    });
    const { onChange, user } = renderEditor({ widgetTypes: [strict] });
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    await screen.findByRole('dialog');
    await user.click(screen.getByRole('radio', { name: 'Strict' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(screen.getByRole('textbox', { name: 'Store' }), 'a');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(
      screen.getByText("Some of this widget's settings can only be set in code."),
    ).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'code' }), 'abc');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('alert')).toHaveTextContent('code: Use capital letters');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('binds a param to a context key from contextSchema', async () => {
    const { onChange, user } = renderEditor({
      contextSchema: z.object({
        customer: z.string().meta({ title: 'customer' }),
        region: z.enum(['eu', 'us']).meta({ title: 'region' }),
        year: z.int(),
      }),
    });
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    await screen.findByRole('dialog');
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: /KPI/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    // A text param can take any text key; the year (a number) isn't offered.
    const storeSource = within(dialog).getByRole('combobox', { name: 'Where Store comes from' });
    expect(
      within(storeSource)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['A value set here', "The page's customer", "The page's region"]);
    await user.selectOptions(storeSource, 'customer');
    expect(within(dialog).queryByRole('textbox', { name: 'Store' })).not.toBeInTheDocument();
    expect(within(dialog).getByText("Store follows the page's customer.")).toBeInTheDocument();

    // The required Store field is bound, so the step passes without a value.
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(onChange.mock.lastCall![0].widgets[0].queries).toEqual([
      {
        slot: 'primary',
        dataSourceId: 'revenue',
        params: { region: 'eu', storeId: { $ctx: 'customer' } },
      },
    ]);
  });

  it('offers no binding without a contextSchema', async () => {
    const { user } = renderEditor();
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    await screen.findByRole('dialog');
    await user.click(screen.getByRole('radio', { name: /KPI/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.queryByRole('combobox', { name: /comes from/ })).not.toBeInTheDocument();
  });

  it('hides the button when no widget types are registered', () => {
    renderEditor({ widgetTypes: [] });
    expect(screen.queryByRole('button', { name: 'Add widget' })).not.toBeInTheDocument();
  });
});

describe('editing a widget', () => {
  const contextSchema = z.object({ storeId: z.string().meta({ title: 'store' }) });
  const saved: DashboardJson = {
    version: 1,
    layout: { lg: [{ i: 'sales', x: 2, y: 1, w: 4, h: 2 }] },
    widgets: [
      {
        id: 'sales',
        type: 'kpi',
        title: 'Store A',
        queries: [
          {
            slot: 'primary',
            dataSourceId: 'revenue',
            params: { storeId: bind('storeId', 'a'), region: 'us' },
          },
          // Only code can add a second query for a slot; the wizard leaves it alone.
          { slot: 'primary', dataSourceId: 'revenue', params: { storeId: 'b' } },
        ],
        options: { prefix: '€', decimals: 2, accent: 'teal' },
      },
    ],
  };

  it('opens the wizard filled in from the widget and saves it in place', async () => {
    const { onChange, user } = renderEditor({ dashboard: saved, contextSchema });
    await user.click(screen.getByRole('button', { name: 'Edit Store A' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit widget' });
    expect(within(dialog).getByRole('radio', { name: /KPI/ })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    expect(within(dialog).getByRole('combobox', { name: 'Data for primary' })).toHaveValue(
      'revenue',
    );
    expect(within(dialog).getByRole('combobox', { name: 'Where Store comes from' })).toHaveValue(
      'storeId',
    );
    expect(within(dialog).getByRole('combobox', { name: 'region' })).toHaveValue('us');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'region' }), 'eu');
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    const title = within(dialog).getByRole('textbox', { name: 'Title' });
    expect(title).toHaveValue('Store A');
    expect(within(dialog).getByRole('textbox', { name: 'prefix' })).toHaveValue('€');
    expect(within(dialog).getByRole('spinbutton', { name: 'decimals' })).toHaveValue(2);
    await user.clear(title);
    await user.type(title, 'Store B');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const next = onChange.mock.lastCall![0] as DashboardJson;
    expect(next.widgets).toEqual([
      {
        ...saved.widgets[0],
        title: 'Store B',
        queries: [
          {
            slot: 'primary',
            dataSourceId: 'revenue',
            params: { storeId: bind('storeId', 'a'), region: 'eu' },
          },
          saved.widgets[0]!.queries[1],
        ],
      },
    ]);
    expect(next.layout).toEqual(saved.layout);
    expect(screen.getByText('Updated Store B')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    // The saved dashboard was version 1; the editor hands back the upgraded document.
    expect(onChange.mock.lastCall![0]).toEqual({ ...saved, version: 2 });
  });

  it('keeps a param bound to a variable, which the wizard has no input for yet', async () => {
    const query = {
      slot: 'primary',
      dataSourceId: 'revenue',
      params: { storeId: bindVariable('store', 'a'), region: 'us' },
    };
    const bound: DashboardJson = {
      version: 2,
      variables: [{ name: 'store', type: 'text', label: 'Store', default: 'b' }],
      layout: saved.layout,
      widgets: [{ id: 'sales', type: 'kpi', title: 'Store A', queries: [query] }],
    };
    const { onChange, user } = renderEditor({ dashboard: bound, contextSchema });
    await user.click(screen.getByRole('button', { name: 'Edit Store A' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit widget' });
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    // storeId is required, but it is bound, so it has no input and nothing to check.
    expect(within(dialog).queryByRole('combobox', { name: /Where Store comes from/ })).toBeNull();
    expect(within(dialog).queryByRole('textbox', { name: /Store/ })).toBeNull();
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'region' }), 'eu');
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const next = onChange.mock.lastCall![0] as DashboardJson;
    expect(next.widgets[0]!.queries).toEqual([
      { ...query, params: { storeId: bindVariable('store', 'a'), region: 'eu' } },
    ]);
    expect(next.variables).toEqual(bound.variables);
  });

  it('drops settings of the old type when the type changes', async () => {
    const { onChange, user } = renderEditor({ dashboard: saved });
    await user.click(screen.getByRole('button', { name: 'Edit Store A' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit widget' });
    await user.click(within(dialog).getByRole('radio', { name: /Chart/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(within(dialog).getByRole('textbox', { name: 'Title' })).toHaveValue('Store A');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(onChange.mock.lastCall![0].widgets).toEqual([
      {
        id: 'sales',
        type: 'chart',
        title: 'Store A',
        queries: [{ slot: 'primary', dataSourceId: 'visits' }],
      },
    ]);
  });

  it('offers no edit button for a widget type that is not registered', () => {
    renderEditor({
      dashboard: { ...saved, widgets: [{ id: 'sales', type: 'gauge', queries: [] }] },
    });
    expect(screen.getByRole('button', { name: 'Remove gauge' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
  });
});
