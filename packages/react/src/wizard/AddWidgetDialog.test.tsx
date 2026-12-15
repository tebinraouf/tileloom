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
import { defineAction } from '@tileloom/core/actions';
import { Dashboard, type DashboardProps } from '../Dashboard';
import { formWidget } from '../form-widget';
import { defaultLabels } from '../labels';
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
    // Native email, url and date inputs must never show the browser's own bubbles.
    expect(dialog.querySelector('form')).toHaveAttribute('novalidate');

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
    expect(await screen.findByRole('button', { name: 'Move Store A' })).toHaveFocus();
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
    await user.selectOptions(storeSource, "The page's customer");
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
    await user.click(await screen.findByRole('button', { name: 'Edit Store A' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit widget' });
    expect(within(dialog).getByRole('radio', { name: /KPI/ })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    expect(within(dialog).getByRole('combobox', { name: 'Data for primary' })).toHaveValue(
      'revenue',
    );
    expect(
      within(dialog).getByRole('combobox', { name: 'Where Store comes from' }),
    ).toHaveDisplayValue("The page's store");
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

  it('drops settings of the old type when the type changes', async () => {
    const { onChange, user } = renderEditor({ dashboard: saved });
    await user.click(await screen.findByRole('button', { name: 'Edit Store A' }));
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

  it('offers no edit button for a widget type that is not registered', async () => {
    renderEditor({
      dashboard: { ...saved, widgets: [{ id: 'sales', type: 'gauge', queries: [] }] },
    });
    expect(await screen.findByRole('button', { name: 'Remove gauge' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit gauge' })).not.toBeInTheDocument();
  });
});

describe('binding a param to a filter', () => {
  const orders = defineDataSource({
    id: 'orders',
    name: 'Orders',
    returns: 'scalar',
    paramsSchema: z.object({
      search: z.string(),
      minTotal: z.number().optional(),
      region: z.enum(['eu', 'us']).optional(),
      paid: z.boolean().default(false),
      // The wizard has no field for an object, so only code can set or bind this one.
      period: z.object({ from: z.string(), to: z.string() }).optional(),
    }),
    query: async () => ({ value: 1 }),
  });
  const variables: DashboardJson['variables'] = [
    { name: 'search', type: 'text', label: 'Search' },
    { name: 'minTotal', type: 'number', label: 'Minimum total' },
    {
      name: 'region',
      type: 'select',
      label: 'Region',
      default: 'eu',
      options: [{ value: 'eu', label: 'Europe' }, { value: 'us' }],
    },
    { name: 'plan', type: 'select', label: 'Plan', options: [{ value: 'free' }, { value: 'eu' }] },
    { name: 'period', type: 'dateRange', label: 'Period' },
    { name: 'market', type: 'select', options: [{ value: 'us' }] },
  ];
  const withFilters: DashboardJson = { version: 2, variables, layout: { lg: [] }, widgets: [] };
  const dataSources = [orders, revenue];
  const waits = defaultLabels.boundToVariableWaits;

  const optionsOf = (select: HTMLElement) =>
    within(select)
      .getAllByRole('option')
      .map((option) => option.textContent);
  const source = (dialog: HTMLElement, param: string) =>
    within(dialog).getByRole('combobox', { name: `Where ${param} comes from` });

  /** Opens the wizard on its data step, for a new KPI or for the widget titled `edit`. */
  async function openDataStep(dashboard: DashboardJson, edit?: string) {
    const rendered = renderEditor({ dashboard, dataSources });
    const { user } = rendered;
    await user.click(
      await screen.findByRole('button', { name: edit ? `Edit ${edit}` : 'Add widget' }),
    );
    const dialog = await screen.findByRole('dialog');
    if (!edit) await user.click(within(dialog).getByRole('radio', { name: /KPI/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    return { ...rendered, dialog };
  }

  async function finish(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.click(within(dialog).getByRole('button', { name: /^(Add|Save)$/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  }

  const editing = (params: Record<string, unknown>): DashboardJson => ({
    ...withFilters,
    layout: { lg: [{ i: 'w', x: 0, y: 0, w: 3, h: 2 }] },
    widgets: [
      {
        id: 'w',
        type: 'kpi',
        title: 'Orders',
        queries: [{ slot: 'primary', dataSourceId: 'orders', params: params as never }],
      },
    ],
  });

  it('offers each param the filters whose values it accepts, after the fixed value', async () => {
    const { dialog } = await openDataStep(withFilters);
    // Text takes text, lists and either end of a date range, but not a number.
    expect(optionsOf(source(dialog, 'search'))).toEqual([
      'A value set here',
      'The Search filter',
      'The Region filter',
      'The Plan filter',
      "The Period filter's start date",
      "The Period filter's end date",
      'The market filter',
    ]);
    expect(optionsOf(source(dialog, 'minTotal'))).toEqual([
      'A value set here',
      'The Minimum total filter',
    ]);
    // Plan has a choice ("free") that the region param would reject, so it isn't offered.
    expect(optionsOf(source(dialog, 'region'))).toEqual([
      'A value set here',
      'The Region filter',
      'The market filter',
    ]);
    expect(within(dialog).queryByRole('combobox', { name: /paid comes from/ })).toBeNull();
    expect(within(dialog).getByRole('checkbox', { name: 'paid' })).toBeInTheDocument();
  });

  it('lists context keys before filters and keeps a key and a filter of one name apart', async () => {
    const { user, onChange } = renderEditor({
      dashboard: withFilters,
      dataSources,
      contextSchema: z.object({ region: z.enum(['eu', 'us']) }),
    });
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: /KPI/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(optionsOf(source(dialog, 'region'))).toEqual([
      'A value set here',
      "The page's region",
      'The Region filter',
      'The market filter',
    ]);
    await user.selectOptions(source(dialog, 'region'), 'The Region filter');
    await user.selectOptions(source(dialog, 'search'), "The page's region");
    await finish(user, dialog);
    expect(onChange.mock.lastCall![0].widgets[0].queries[0].params).toEqual({
      paid: false,
      region: { $var: 'region' },
      search: { $ctx: 'region' },
    });
  });

  it('binds a text, a number and a select param, and says when the widget will wait', async () => {
    const { user, dialog, onChange } = await openDataStep(withFilters);
    await user.selectOptions(source(dialog, 'search'), "The Period filter's start date");
    await user.selectOptions(source(dialog, 'minTotal'), 'The Minimum total filter');
    await user.selectOptions(source(dialog, 'region'), 'The Region filter');

    // A bound param has no input; search is required and still lets the step through.
    expect(within(dialog).queryByRole('textbox', { name: 'search' })).toBeNull();
    expect(within(dialog).queryByRole('spinbutton', { name: 'minTotal' })).toBeNull();
    expect(within(dialog).queryByRole('combobox', { name: 'region' })).toBeNull();
    // Period and Minimum total have no default, so their widgets start out waiting. Region has one.
    expect(within(dialog).getByText(`Viewers set search with this filter. ${waits}`)).toBeVisible();
    expect(
      within(dialog).getByText(`Viewers set minTotal with this filter. ${waits}`),
    ).toBeVisible();
    expect(within(dialog).getByText('Viewers set region with this filter.')).toBeVisible();

    await finish(user, dialog);
    expect(onChange.mock.lastCall![0].widgets[0].queries).toEqual([
      {
        slot: 'primary',
        dataSourceId: 'orders',
        params: {
          paid: false,
          search: { $var: 'period.from' },
          minTotal: { $var: 'minTotal' },
          region: { $var: 'region' },
        },
      },
    ]);
  });

  it('binds to the end of a date range, to a list and to a text filter', async () => {
    const { user, dialog, onChange } = await openDataStep(withFilters);
    await user.selectOptions(source(dialog, 'search'), "The Period filter's end date");
    expect(source(dialog, 'search')).toHaveValue('var:period.to');
    await user.selectOptions(source(dialog, 'search'), 'The Plan filter');
    expect(within(dialog).getByText(`Viewers set search with this filter. ${waits}`)).toBeVisible();
    await user.selectOptions(source(dialog, 'search'), 'The Search filter');
    // A text filter always has a value, the empty string at least, so nothing waits for it.
    expect(within(dialog).getByText('Viewers set search with this filter.')).toBeVisible();
    await finish(user, dialog);
    expect(onChange.mock.lastCall![0].widgets[0].queries[0].params).toEqual({
      paid: false,
      search: { $var: 'search' },
    });
  });

  it('shows a saved binding, and keeps it with its default when it is left alone', async () => {
    const params = {
      search: 'shoes',
      minTotal: bindVariable('minTotal', 10),
      region: bindVariable('region'),
      period: bindVariable('period'),
    };
    const { user, dialog, onChange } = await openDataStep(editing(params), 'Orders');
    expect(source(dialog, 'minTotal')).toHaveDisplayValue('The Minimum total filter');
    expect(source(dialog, 'region')).toHaveDisplayValue('The Region filter');
    expect(source(dialog, 'search')).toHaveDisplayValue('A value set here');
    // The binding brings its own default, so the widget has something to show from the start.
    expect(within(dialog).getByText('Viewers set minTotal with this filter.')).toBeVisible();

    await user.clear(within(dialog).getByRole('textbox', { name: 'search' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'search' }), 'boots');
    await finish(user, dialog);
    // `period` is an object param bound in code: no field, and written back as it was.
    expect(onChange.mock.lastCall![0].widgets[0].queries[0].params).toEqual({
      ...params,
      search: 'boots',
      paid: false,
    });
  });

  it('drops the default of a binding that is pointed at another filter', async () => {
    const { user, dialog, onChange } = await openDataStep(
      editing({ search: bindVariable('search', 'shoes') }),
      'Orders',
    );
    await user.selectOptions(source(dialog, 'search'), 'The Plan filter');
    await finish(user, dialog);
    expect(onChange.mock.lastCall![0].widgets[0].queries[0].params).toEqual({
      search: { $var: 'plan' },
      paid: false,
    });
  });

  it('turns a bound param back into a value set in the wizard', async () => {
    const { user, dialog, onChange } = await openDataStep(
      editing({ search: bindVariable('search'), region: bindVariable('region') }),
      'Orders',
    );
    await user.selectOptions(source(dialog, 'search'), 'A value set here');
    await user.selectOptions(source(dialog, 'region'), 'A value set here');
    // The value is required again now that nothing else supplies it.
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(within(dialog).getByRole('textbox', { name: 'search' })).toBeInvalid();
    await user.type(within(dialog).getByRole('textbox', { name: 'search' }), 'hats');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'region' }), 'us');
    await finish(user, dialog);
    expect(onChange.mock.lastCall![0].widgets[0].queries[0].params).toEqual({
      search: 'hats',
      region: 'us',
      paid: false,
    });
  });

  it('checks a param against its schema once it is no longer bound', async () => {
    const coupons = defineDataSource({
      id: 'coupons',
      name: 'Coupons',
      returns: 'scalar',
      paramsSchema: z.object({ code: z.string().min(3) }),
      query: async () => ({ value: 1 }),
    });
    const { user, onChange } = renderEditor({
      dashboard: {
        ...withFilters,
        layout: { lg: [{ i: 'w', x: 0, y: 0, w: 3, h: 2 }] },
        widgets: [
          {
            id: 'w',
            type: 'kpi',
            title: 'Coupons',
            queries: [
              {
                slot: 'primary',
                dataSourceId: 'coupons',
                params: { code: bindVariable('search') },
              },
            ],
          },
        ],
      },
      dataSources: [coupons],
    });
    await user.click(await screen.findByRole('button', { name: 'Edit Coupons' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.selectOptions(source(dialog, 'code'), 'A value set here');
    await user.type(within(dialog).getByRole('textbox', { name: 'code' }), 'a');
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/^Coupons: code: /);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('marks a binding to a missing or unfitting filter and keeps it until it is changed', async () => {
    const params = {
      search: bindVariable('gone.from', 'x'),
      // Plan offers "free", which this param doesn't accept.
      region: bindVariable('plan'),
      // The whole range can't be a number.
      minTotal: bindVariable('period'),
    };
    const { user, dialog, onChange } = await openDataStep(editing(params), 'Orders');
    const search = source(dialog, 'search');
    expect(search).toHaveDisplayValue('"gone.from" (not available)');
    expect(optionsOf(search).at(-1)).toBe('"gone.from" (not available)');
    expect(search).toHaveAccessibleDescription(
      defaultLabels.boundToUnavailableVariable('search', 'gone.from'),
    );
    expect(source(dialog, 'region')).toHaveDisplayValue('"plan" (not available)');
    expect(source(dialog, 'minTotal')).toHaveDisplayValue('"period" (not available)');
    expect(within(dialog).queryByRole('textbox', { name: 'search' })).toBeNull();

    // It doesn't hold the author up, and saving writes all three back untouched.
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.click(within(dialog).getByRole('button', { name: 'Back' }));
    await user.selectOptions(source(dialog, 'minTotal'), 'The Minimum total filter');
    // Once another choice is made the lost one is no longer offered.
    expect(optionsOf(source(dialog, 'minTotal'))).toEqual([
      'A value set here',
      'The Minimum total filter',
    ]);
    await finish(user, dialog);
    expect(onChange.mock.lastCall![0].widgets[0].queries[0].params).toEqual({
      ...params,
      minTotal: { $var: 'minTotal' },
      paid: false,
    });
  });

  it.each([
    ['with filters', withFilters.variables],
    ['without filters or a context schema', undefined],
  ])('shows and keeps a context binding it does not offer, %s', async (_, dashboardVariables) => {
    const params = { search: { $ctx: 'shop.id', default: 'x' }, paid: true };
    const { user, dialog, onChange } = await openDataStep(
      { ...editing(params), variables: dashboardVariables },
      'Orders',
    );
    expect(source(dialog, 'search')).toHaveDisplayValue("The page's shop.id");
    expect(within(dialog).getByText("search follows the page's shop.id.")).toBeVisible();
    expect(within(dialog).queryByRole('textbox', { name: 'search' })).toBeNull();
    await finish(user, dialog);
    expect(onChange.mock.lastCall![0].widgets[0].queries[0].params).toEqual(params);
  });

  it('turns a context binding it does not offer into a checked value set here', async () => {
    const { user, dialog, onChange } = await openDataStep(
      editing({ search: { $ctx: 'shop.id' } }),
      'Orders',
    );
    await user.selectOptions(source(dialog, 'search'), 'A value set here');
    expect(optionsOf(source(dialog, 'search'))).not.toContain("The page's shop.id");
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    const search = within(dialog).getByRole('textbox', { name: 'search' });
    expect(search).toBeInvalid();
    await user.type(search, 'typed-by-author');
    await finish(user, dialog);
    expect(onChange.mock.lastCall![0].widgets[0].queries[0].params).toEqual({
      search: 'typed-by-author',
      paid: false,
    });
  });

  it('goes back to values set in the wizard when the data source changes', async () => {
    const { user, dialog, onChange } = await openDataStep(
      editing({ search: bindVariable('search'), minTotal: bindVariable('minTotal') }),
      'Orders',
    );
    const data = within(dialog).getByRole('combobox', { name: 'Data for primary' });
    await user.selectOptions(data, 'Revenue');
    await user.selectOptions(data, 'Orders');
    expect(source(dialog, 'search')).toHaveDisplayValue('A value set here');
    expect(source(dialog, 'minTotal')).toHaveDisplayValue('A value set here');
    await user.type(within(dialog).getByRole('textbox', { name: 'search' }), 'hats');
    await finish(user, dialog);
    expect(onChange.mock.lastCall![0].widgets[0].queries[0].params).toEqual({
      search: 'hats',
      paid: false,
    });
  });

  it('shows no picker when the dashboard has neither filters nor a context schema', async () => {
    const { dialog } = await openDataStep({ ...withFilters, variables: undefined });
    expect(within(dialog).queryByRole('combobox', { name: /comes from/ })).toBeNull();
  });
});

describe('a form tile in the wizard', () => {
  const createOrder = defineAction({
    id: 'create-order',
    name: 'Create order',
    description: 'Adds an order to the current store.',
    inputSchema: z.object({
      storeId: z.string().meta({ title: 'Store' }),
      product: z.string().min(1).meta({ title: 'Product' }),
      region: z.enum(['eu', 'us']).default('eu').meta({ title: 'Region' }),
      gift: z.boolean().default(false).meta({ title: 'Gift' }),
      items: z.array(z.string()).optional(),
      address: z.object({ city: z.string() }).optional(),
    }),
    run: async () => null,
  });
  const syncNow = defineAction({ id: 'sync', name: 'Sync now', run: async () => null });
  const contextSchema = z.object({ storeId: z.string().meta({ title: 'store' }) });
  const variables = [
    {
      name: 'area',
      type: 'select' as const,
      label: 'Area',
      options: [{ value: 'eu' }, { value: 'us' }],
    },
  ];
  const formDashboard = (options: Record<string, unknown>): DashboardJson => ({
    version: 2,
    title: 'Sales',
    variables,
    layout: { lg: [{ i: 'form-1', x: 0, y: 0, w: 4, h: 6 }] },
    widgets: [
      { id: 'form-1', type: 'form', title: 'New order', queries: [], options: options as never },
    ],
  });
  const formEditor = (props: Partial<DashboardProps> = {}) =>
    renderEditor({
      dashboard: { ...empty, version: 2, variables },
      widgetTypes: [kpi, formWidget],
      actions: [createOrder, syncNow],
      contextSchema,
      context: { storeId: 's1' },
      ...props,
    });
  const source = (dialog: HTMLElement, field: string) =>
    within(dialog).getByRole('combobox', { name: `Where ${field} comes from` });
  const optionsOf = (select: HTMLElement) =>
    within(select)
      .getAllByRole('option')
      .map((option) => option.textContent);
  const next = (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) =>
    user.click(within(dialog).getByRole('button', { name: 'Next' }));
  async function openEdit(options: Record<string, unknown>, props: Partial<DashboardProps> = {}) {
    const result = formEditor({ dashboard: formDashboard(options), ...props });
    await result.user.click(await screen.findByRole('button', { name: 'Edit New order' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit widget' });
    await next(result.user, dialog);
    return { ...result, dialog };
  }

  it('offers the form only when the host registered an action', async () => {
    const { user } = formEditor({ actions: undefined });
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
    expect(within(dialog).getByRole('radio', { name: /KPI/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole('radio', { name: /Form/ })).not.toBeInTheDocument();
  });

  it('picks an action, binds its inputs and adds the tile', async () => {
    const { onChange, user } = formEditor();
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
    expect(
      within(dialog).getByText(
        'A form that viewers fill in and submit. It runs one of your actions.',
      ),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('radio', { name: /Form/ }));
    await next(user, dialog);

    expect(within(dialog).getByText('Step 2 of 3: Choose its action')).toHaveFocus();
    const action = within(dialog).getByRole('combobox', { name: 'Action' });
    expect(action).toHaveValue('create-order');
    expect(action).toBeRequired();
    expect(optionsOf(action)).toEqual(['Create order', 'Sync now']);
    expect(action).toHaveAccessibleDescription('Adds an order to the current store.');

    // Only inputs with something to bind to get a picker, and none gets a field to fill in.
    expect(optionsOf(source(dialog, 'Store'))).toEqual([
      'Viewers fill it in',
      "The page's store",
      'The Area filter',
    ]);
    expect(optionsOf(source(dialog, 'Product'))).toEqual([
      'Viewers fill it in',
      "The page's store",
      'The Area filter',
    ]);
    expect(optionsOf(source(dialog, 'Region'))).toEqual(['Viewers fill it in', 'The Area filter']);
    expect(within(dialog).queryByRole('combobox', { name: /Gift/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Viewers fill in Store, Product, Region, Gift.')).toBeVisible();
    expect(
      within(dialog).getByText(
        "A form can't ask for items, address. The action must work without them.",
      ),
    ).toBeVisible();

    await user.selectOptions(source(dialog, 'Store'), "The page's store");
    expect(
      within(dialog).getByText(
        "Store follows the page's store. Viewers see the value but can't change it.",
      ),
    ).toBeVisible();
    await user.selectOptions(source(dialog, 'Region'), 'The Area filter');
    // A filter without a default makes a data widget wait. A form says nothing about that.
    expect(
      within(dialog).getByText(
        "Viewers set Region with this filter. Viewers see the value but can't change it.",
      ),
    ).toBeVisible();
    expect(within(dialog).getByText('Viewers fill in Product, Gift.')).toBeVisible();

    await next(user, dialog);
    expect(within(dialog).getByText('Step 3 of 3: Settings')).toBeInTheDocument();
    // The title is the only setting, and there's no note about settings made in code.
    expect(within(dialog).getAllByRole('textbox')).toHaveLength(1);
    expect(within(dialog).queryByText(/only be set in code/)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    expect(onChange.mock.lastCall![0].widgets).toEqual([
      {
        id: 'form-1',
        type: 'form',
        title: 'Create order',
        queries: [],
        options: {
          action: 'create-order',
          inputs: { storeId: { $ctx: 'storeId' }, region: { $var: 'area' } },
        },
      },
    ]);
    expect(onChange.mock.lastCall![0].layout.lg).toEqual([{ i: 'form-1', x: 0, y: 0, w: 4, h: 6 }]);
    expect(screen.getByText('Added Create order')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Move Create order' })).toHaveFocus();
  });

  it('resets the bindings when the action changes, and says when nothing is filled in', async () => {
    const { onChange, user } = formEditor();
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
    await user.click(within(dialog).getByRole('radio', { name: /Form/ }));
    await next(user, dialog);
    await user.selectOptions(source(dialog, 'Store'), "The page's store");
    const action = within(dialog).getByRole('combobox', { name: 'Action' });
    await user.selectOptions(action, 'Sync now');
    expect(within(dialog).queryByRole('combobox', { name: /comes from/ })).not.toBeInTheDocument();
    expect(action).not.toHaveAccessibleDescription();
    expect(
      within(dialog).getByText('This action needs nothing filled in. The tile shows one button.'),
    ).toBeVisible();
    await user.selectOptions(action, 'Create order');
    expect(source(dialog, 'Store')).toHaveDisplayValue('Viewers fill it in');

    await user.selectOptions(action, 'Sync now');
    await next(user, dialog);
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), ' Sync ');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(onChange.mock.lastCall![0].widgets).toEqual([
      { id: 'form-1', type: 'form', title: 'Sync', queries: [], options: { action: 'sync' } },
    ]);
  });

  it('opens a saved form and writes back what the author left alone', async () => {
    const inputs = {
      storeId: { $ctx: 'storeId', default: 'main' },
      region: { $var: 'gone' },
      product: 'Tea',
      gift: true,
      items: { $ctx: 'cart' },
      legacy: 'kept',
    };
    const { dialog, user, onChange } = await openEdit({ action: 'create-order', inputs });
    expect(within(dialog).getByRole('combobox', { name: 'Action' })).toHaveValue('create-order');
    expect(source(dialog, 'Store')).toHaveDisplayValue("The page's store");
    expect(source(dialog, 'Region')).toHaveDisplayValue('"gone" (not available)');
    expect(source(dialog, 'Region')).toHaveAccessibleDescription(/reads a filter named "gone"/);
    // A fixed value set in code has no control here. It's kept on save.
    expect(source(dialog, 'Product')).toHaveDisplayValue('Viewers fill it in');
    await next(user, dialog);
    expect(within(dialog).getByRole('textbox', { name: 'Title' })).toHaveValue('New order');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onChange.mock.lastCall![0].widgets[0]).toEqual({
      id: 'form-1',
      type: 'form',
      title: 'New order',
      queries: [],
      options: { action: 'create-order', inputs },
    });
    expect(screen.getByText('Updated New order')).toBeInTheDocument();
  });

  it('drops a binding the author clears and replaces one that is pointed elsewhere', async () => {
    const { dialog, user, onChange } = await openEdit({
      action: 'create-order',
      inputs: {
        storeId: { $ctx: 'storeId', default: 'main' },
        region: { $var: 'area', default: 'eu' },
        product: 'Tea',
      },
    });
    await user.selectOptions(source(dialog, 'Store'), 'Viewers fill it in');
    await user.selectOptions(source(dialog, 'Product'), 'The Area filter');
    await next(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onChange.mock.lastCall![0].widgets[0].options).toEqual({
      action: 'create-order',
      inputs: { region: { $var: 'area', default: 'eu' }, product: { $var: 'area' } },
    });
  });

  it('shows and keeps a context binding it does not offer', async () => {
    const inputs = {
      storeId: { $ctx: 'shop.id', default: 'main' },
      // A key from contextSchema that doesn't fit this input is shown by its title.
      gift: { $ctx: 'storeId' },
    };
    const { dialog, user, onChange } = await openEdit({ action: 'create-order', inputs });
    expect(source(dialog, 'Store')).toHaveDisplayValue("The page's shop.id");
    expect(
      within(dialog).getByText(
        "Store follows the page's shop.id. Viewers see the value but can't change it.",
      ),
    ).toBeVisible();
    expect(source(dialog, 'Gift')).toHaveDisplayValue("The page's store");
    expect(within(dialog).getByText('Viewers fill in Product, Region.')).toBeVisible();
    await next(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onChange.mock.lastCall![0].widgets[0].options).toEqual({
      action: 'create-order',
      inputs,
    });
  });

  it('leaves an input to viewers once a binding it does not offer is cleared', async () => {
    const options = { action: 'create-order', inputs: { storeId: { $ctx: 'shop.id' } } };
    const { dialog, user, onChange } = await openEdit(options, {
      contextSchema: undefined,
      dashboard: { ...formDashboard(options), variables: undefined },
    });
    // Without a context schema or filters, only the kept binding gives Store a picker.
    expect(optionsOf(source(dialog, 'Store'))).toEqual([
      'Viewers fill it in',
      "The page's shop.id",
    ]);
    expect(within(dialog).queryByRole('combobox', { name: 'Where Product comes from' })).toBeNull();
    await user.selectOptions(source(dialog, 'Store'), 'Viewers fill it in');
    // With the kept binding gone there is nothing left to pick, as for any other input.
    expect(within(dialog).queryByRole('combobox', { name: /comes from/ })).toBeNull();
    expect(within(dialog).getByText('Viewers fill in Store, Product, Region, Gift.')).toBeVisible();
    await next(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onChange.mock.lastCall![0].widgets[0].options).toEqual({ action: 'create-order' });
  });

  it('drops the old inputs when the action changes', async () => {
    const { dialog, user, onChange } = await openEdit({
      action: 'create-order',
      inputs: { storeId: { $ctx: 'storeId' }, legacy: 'kept' },
    });
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Action' }), 'Sync now');
    await next(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onChange.mock.lastCall![0].widgets[0].options).toEqual({ action: 'sync' });
  });

  it('asks for an action when the saved one is no longer registered', async () => {
    const { dialog, user, onChange } = await openEdit(
      { action: 'retired', inputs: { storeId: { $ctx: 'storeId' } } },
      { actions: [syncNow] },
    );
    const action = within(dialog).getByRole('combobox', { name: 'Action' });
    expect(action).toHaveValue('');
    await next(user, dialog);
    expect(action).toHaveAccessibleDescription('Required');
    expect(within(dialog).getByText('Step 2 of 3: Choose its action')).toBeInTheDocument();
    await user.selectOptions(action, 'Sync now');
    await next(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onChange.mock.lastCall![0].widgets[0].options).toEqual({ action: 'sync' });
  });

  it('still lists the form for a saved tile when no action is registered, and reads odd options as empty', async () => {
    const { dialog, user } = await openEdit(
      { action: 7, inputs: 'nonsense' },
      { actions: undefined },
    );
    const action = within(dialog).getByRole('combobox', { name: 'Action' });
    expect(action).toHaveValue('');
    await user.click(within(dialog).getByRole('button', { name: 'Back' }));
    expect(within(dialog).getByRole('radio', { name: /Form/ })).toBeChecked();
  });

  it('recognises a form type the host renamed', async () => {
    const { user } = formEditor({
      widgetTypes: [kpi, { ...formWidget, type: 'pedido', name: 'Formulario' }],
    });
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
    await user.click(within(dialog).getByRole('radio', { name: /Formulario/ }));
    await next(user, dialog);
    expect(within(dialog).getByRole('combobox', { name: 'Action' })).toHaveValue('create-order');
  });
});
