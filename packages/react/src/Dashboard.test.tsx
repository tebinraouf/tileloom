import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import * as z from 'zod';
import {
  bind,
  bindVariable,
  defineDataSource,
  type Dashboard as DashboardJson,
} from '@tileloom/core';
import { Dashboard } from './Dashboard';
import { defaultLabels, type Labels } from './labels';
import { defineWidgetType, type WidgetProps } from './widget-type';

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: z.object({ storeId: z.string() }),
  query: async ({ storeId }) => ({ value: storeId === 'a' ? 100 : 200 }),
});

const broken = defineDataSource({
  id: 'broken',
  name: 'Broken',
  returns: 'scalar',
  // Returns the wrong shape on purpose; dev-mode validation should catch it.
  query: async () => ({ value: { nested: true } }) as never,
});

function KpiView({ data, options }: WidgetProps<{ prefix: string }>) {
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
  component: KpiView,
});

function dashboardWith(widgets: DashboardJson['widgets']): DashboardJson {
  return {
    version: 1,
    title: 'Sales',
    layout: {
      lg: widgets.map((widget, index) => ({ i: widget.id, x: 0, y: index * 2, w: 4, h: 2 })),
    },
    widgets,
  };
}

/** Stubs every element's width until the returned handle is disposed. */
function stubWidth(width: number) {
  const spy = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
  return { [Symbol.dispose]: () => spy.mockRestore() };
}

function renderDashboard(
  dashboard: DashboardJson,
  props: Partial<Parameters<typeof Dashboard>[0]> = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[kpi]}
      dataSources={[revenue, broken]}
      queryClient={queryClient}
      {...props}
    />,
  );
}

describe('<Dashboard> in view mode', () => {
  it('renders each widget with its data and the schema defaults for its options', async () => {
    renderDashboard(
      dashboardWith([
        {
          id: 'w1',
          type: 'kpi',
          title: 'Revenue',
          queries: [{ slot: 'primary', dataSourceId: 'revenue', params: { storeId: 'a' } }],
        },
      ]),
    );
    expect(screen.getByRole('region', { name: 'Sales' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Revenue' })).toHaveTextContent('Loading');
    expect(await screen.findByText('$100')).toBeInTheDocument();
  });

  it('waits for missing context and loads once it arrives', async () => {
    const dashboard = dashboardWith([
      {
        id: 'w1',
        type: 'kpi',
        queries: [
          { slot: 'primary', dataSourceId: 'revenue', params: { storeId: bind('storeId') } },
        ],
      },
    ]);
    const { rerender } = renderDashboard(dashboard);
    expect(screen.getByText('Waiting for storeId')).toBeInTheDocument();
    const queryClient = new QueryClient();
    rerender(
      <Dashboard
        dashboard={dashboard}
        widgetTypes={[kpi]}
        dataSources={[revenue]}
        context={{ storeId: 'b' }}
        queryClient={queryClient}
      />,
    );
    expect(await screen.findByText('$200')).toBeInTheDocument();
  });

  it('shows a placeholder for an unknown widget type', () => {
    renderDashboard(dashboardWith([{ id: 'w1', type: 'gauge', title: 'Speed', queries: [] }]));
    expect(screen.getByRole('article', { name: 'Speed' })).toHaveTextContent(
      'This widget\'s type "gauge" isn\'t available.',
    );
  });

  it('shows an error for an unknown data source', async () => {
    renderDashboard(
      dashboardWith([
        { id: 'w1', type: 'kpi', queries: [{ slot: 'primary', dataSourceId: 'gone' }] },
      ]),
    );
    expect(await screen.findByText("Couldn't load this widget.")).toBeInTheDocument();
    expect(screen.getByText('The data source "gone" isn\'t registered.')).toBeInTheDocument();
  });

  it('checks results against their shape in development builds', async () => {
    renderDashboard(
      dashboardWith([
        { id: 'w1', type: 'kpi', queries: [{ slot: 'primary', dataSourceId: 'broken' }] },
      ]),
    );
    expect(await screen.findByText("Couldn't load this widget.")).toBeInTheDocument();
  });

  it('shows an error when options fail the widget type schema', () => {
    renderDashboard(
      dashboardWith([
        {
          id: 'w1',
          type: 'kpi',
          options: { prefix: 5 },
          queries: [{ slot: 'primary', dataSourceId: 'revenue', params: { storeId: 'a' } }],
        },
      ]),
    );
    expect(screen.getByText(/settings aren't valid/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();
  });

  it('fills a $var param from the default of the variable', async () => {
    const query = vi.fn(async ({ storeId }: { storeId: string }) => ({ value: storeId }));
    const store = defineDataSource({
      id: 'store',
      name: 'Store',
      returns: 'scalar',
      paramsSchema: z.object({ storeId: z.string(), from: z.string() }),
      query,
    });
    renderDashboard(
      {
        ...dashboardWith([
          {
            id: 'w1',
            type: 'kpi',
            queries: [
              {
                slot: 'primary',
                dataSourceId: 'store',
                params: { storeId: bindVariable('store'), from: bindVariable('period.from') },
              },
            ],
          },
        ]),
        version: 2,
        variables: [
          { name: 'store', type: 'select', options: [{ value: 'north' }], default: 'north' },
          { name: 'period', type: 'dateRange', default: { from: '2026-11-01', to: '2026-11-30' } },
        ],
      },
      // A context key with the same name is not what $var reads.
      { dataSources: [store], context: { store: 'from context' } },
    );
    expect(await screen.findByText('$north')).toBeInTheDocument();
    expect(query).toHaveBeenCalledWith(
      { storeId: 'north', from: '2026-11-01' },
      expect.objectContaining({ context: { store: 'from context' } }),
    );
  });

  it('says which context keys and variables a tile is waiting for, by label', () => {
    renderDashboard({
      ...dashboardWith([
        {
          id: 'w1',
          type: 'kpi',
          queries: [
            {
              slot: 'primary',
              dataSourceId: 'revenue',
              params: {
                storeId: bind('storeId'),
                region: bindVariable('region'),
                from: bindVariable('period.from'),
                to: bindVariable('period.to'),
                other: bindVariable('undeclared'),
              },
            },
          ],
        },
      ]),
      version: 2,
      variables: [
        { name: 'region', type: 'select', label: 'Region', options: [{ value: 'north' }] },
        { name: 'period', type: 'dateRange' },
      ],
    });
    expect(screen.getByText('Waiting for storeId, Region, period, undeclared')).toBeInTheDocument();
  });

  it('loads a version 1 dashboard whose param looks like a variable binding, and waits', () => {
    renderDashboard(
      dashboardWith([
        {
          id: 'w1',
          type: 'kpi',
          queries: [
            { slot: 'primary', dataSourceId: 'revenue', params: { storeId: { $var: 'x' } } },
          ],
        },
      ]),
    );
    expect(screen.getByText('Waiting for x')).toBeInTheDocument();
  });

  it('lists the errors of a dashboard that cannot render', () => {
    renderDashboard({
      version: 1,
      layout: { lg: [] },
      widgets: 'nope',
    } as unknown as DashboardJson);
    expect(screen.getByRole('alert')).toHaveTextContent("This dashboard couldn't be loaded.");
    expect(screen.getByRole('alert')).toHaveTextContent('widgets');
  });

  it('says so when there are no widgets, using overridden labels', () => {
    renderDashboard(dashboardWith([]), { labels: { emptyDashboard: 'Nothing here' } });
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });

  it('places a widget that is missing from the layout', async () => {
    const dashboard = dashboardWith([]);
    dashboard.widgets.push({
      id: 'w1',
      type: 'kpi',
      queries: [{ slot: 'primary', dataSourceId: 'revenue', params: { storeId: 'a' } }],
    });
    renderDashboard(dashboard);
    expect(await screen.findByText('$100')).toBeInTheDocument();
  });

  it('shows an empty state when every result is empty', async () => {
    const nothing = defineDataSource({
      id: 'nothing',
      name: 'Nothing',
      returns: 'scalar',
      query: async () => ({ value: null }),
    });
    renderDashboard(
      dashboardWith([
        { id: 'w1', type: 'kpi', queries: [{ slot: 'primary', dataSourceId: 'nothing' }] },
      ]),
      { dataSources: [nothing] },
    );
    expect(await screen.findByText('No data')).toBeInTheDocument();
  });

  it('shows why a query failed and retries on request', async () => {
    const user = userEvent.setup();
    let calls = 0;
    const flaky = defineDataSource({
      id: 'flaky',
      name: 'Flaky',
      returns: 'scalar',
      query: async () => {
        calls += 1;
        if (calls === 1) throw new Error('HTTP 503');
        return { value: 42 };
      },
    });
    renderDashboard(
      dashboardWith([
        { id: 'w1', type: 'kpi', queries: [{ slot: 'primary', dataSourceId: 'flaky' }] },
      ]),
      { dataSources: [flaky] },
    );
    expect(await screen.findByText('HTTP 503')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('$42')).toBeInTheDocument();
  });

  it('refreshes a widget from its header button', async () => {
    const user = userEvent.setup();
    const query = vi.fn(async () => ({ value: 1 }));
    const source = defineDataSource({ id: 'one', name: 'One', returns: 'scalar', query });
    renderDashboard(
      dashboardWith([
        {
          id: 'w1',
          type: 'kpi',
          title: 'One',
          queries: [{ slot: 'primary', dataSourceId: 'one' }],
        },
      ]),
      { dataSources: [source] },
    );
    expect(await screen.findByText('$1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(query).toHaveBeenCalledTimes(2));
  });

  it('takes every string it shows from labels', async () => {
    const labels: Labels = {
      loading: 'L-loading',
      refresh: 'L-refresh',
      retry: 'L-retry',
      empty: 'L-empty',
      waitingForContext: (missing) => `L-waiting ${missing.join('+')}`,
      queryFailed: 'L-failed',
      invalidOptions: 'L-options',
      unknownWidgetType: (type) => `L-type ${type}`,
      unknownDataSource: (id) => `L-source ${id}`,
      invalidDashboard: 'L-invalid',
      emptyDashboard: 'L-no-widgets',
      edit: 'L-edit',
      save: 'L-save',
      saving: 'L-saving',
      cancel: 'L-cancel',
      saveFailed: 'L-save-failed',
      unsavedChanges: 'L-unsaved',
      moveWidget: (title) => `L-move ${title}`,
      removeWidget: (title) => `L-remove ${title}`,
      editWidget: (title) => `L-edit ${title}`,
      keyboardHint: 'L-keys',
      widgetMoved: (title, column, row) => `L-moved ${title} ${column} ${row}`,
      widgetResized: (title, width, height) => `L-resized ${title} ${width} ${height}`,
      addWidget: 'L-add-widget',
      undo: 'L-undo',
      redo: 'L-redo',
      changeUndone: 'L-undone',
      changeRedone: 'L-redone',
      wizardTitle: 'L-wizard',
      editWidgetTitle: 'L-edit-widget',
      wizardStep: (step, total) => `L-step ${step}/${total}`,
      chooseWidgetType: 'L-choose-type',
      chooseData: 'L-choose-data',
      widgetSettings: 'L-settings',
      dataFor: (slot) => `L-data ${slot}`,
      noDataSource: 'L-none',
      noMatchingDataSource: (shapes) => `L-no-source ${shapes.join('+')}`,
      widgetTitle: 'L-title',
      back: 'L-back',
      next: 'L-next',
      add: 'L-add',
      fieldRequired: 'L-required',
      notANumber: 'L-nan',
      wholeNumber: 'L-whole',
      atLeast: (min) => `L-min ${min}`,
      atMost: (max) => `L-max ${max}`,
      settingsInCode: 'L-in-code',
      widgetAdded: (title) => `L-added ${title}`,
      widgetUpdated: (title) => `L-updated ${title}`,
      valueSource: (param) => `L-source-of ${param}`,
      fixedValue: 'L-fixed',
      contextValue: (key) => `L-context ${key}`,
      boundToContext: (param, key) => `L-bound ${param} ${key}`,
      dashboardSettings: 'L-dashboard-settings',
      dashboardTitle: 'L-dashboard-title',
      autoRefresh: 'L-auto-refresh',
      autoRefreshHelp: 'L-auto-refresh-help',
      autoRefreshOff: 'L-off',
      autoRefreshEvery: (seconds) => `L-every ${seconds}`,
      dashboardSettingsUpdated: 'L-settings-updated',
      filters: 'L-filters',
      resetFilters: 'L-reset-filters',
      filtersReset: 'L-filters-reset',
      filterApplied: (label) => `L-applied ${label}`,
      filterInvalid: (label, message) => `L-invalid ${label} ${message}`,
      filterChoose: 'L-choose',
      filterDateFrom: (label) => `L-from ${label}`,
      filterDateTo: (label) => `L-to ${label}`,
      filterDateSeparator: 'L-between',
      filterDateOrder: 'L-date-order',
      filterDateIncomplete: 'L-date-incomplete',
      variableValue: (filter) => `L-filter ${filter}`,
      variableDateFrom: (filter) => `L-filter-from ${filter}`,
      variableDateTo: (filter) => `L-filter-to ${filter}`,
      variableUnavailable: (ref) => `L-unavailable ${ref}`,
      boundToVariable: (param) => `L-bound-filter ${param}`,
      boundToVariableWaits: 'L-filter-waits',
      boundToUnavailableVariable: (param, ref) => `L-lost ${param} ${ref}`,
      chooseAction: 'L-choose-action',
      action: 'L-action',
      unknownAction: (id) => `L-action ${id}`,
      formViewerFills: 'L-viewer-fills',
      formInputLocked: 'L-locked',
      formViewerFields: (fields) => `L-fill ${fields.join('+')}`,
      formNoInputs: 'L-no-inputs',
      formUnsupported: (fields) => `L-unsupported ${fields.join('+')}`,
      formOptional: (label) => `L-optional ${label}`,
      formFromContext: 'L-from-page',
      formFromFilter: (filter) => `L-from-filter ${filter}`,
      formYes: 'L-yes',
      formNo: 'L-no',
      confirmAction: (action) => `L-confirm ${action}`,
      confirm: 'L-confirm',
      formWorking: 'L-working',
      actionDone: 'L-done',
      actionSucceeded: (action) => `L-succeeded ${action}`,
      actionFailed: 'L-action-failed',
      formFixFields: (count) => `L-fix ${count}`,
      formEditing: 'L-form-editing',
      editFilters: 'L-edit-filters',
      editFiltersFailed: 'L-edit-filters-failed',
      editLayoutFailed: 'L-edit-layout-failed',
    };
    const nothing = defineDataSource({
      id: 'nothing',
      name: 'Nothing',
      returns: 'scalar',
      query: async () => ({ value: null }),
    });
    const { container } = renderDashboard(
      {
        ...dashboardWith([
          {
            id: 'a',
            type: 'kpi',
            title: 'A',
            queries: [{ slot: 'primary', dataSourceId: 'nothing' }],
          },
          {
            id: 'b',
            type: 'kpi',
            title: 'B',
            queries: [{ slot: 'primary', dataSourceId: 'gone' }],
          },
          {
            id: 'c',
            type: 'kpi',
            title: 'C',
            queries: [{ slot: 'primary', dataSourceId: 'nothing', params: { x: bind('x') } }],
          },
          { id: 'd', type: 'kpi', title: 'D', options: { prefix: 1 }, queries: [] },
          { id: 'e', type: 'gauge', title: 'E', queries: [] },
        ]),
        version: 2,
        variables: [
          { name: 'pick', type: 'select', options: [{ value: 'one' }] },
          { name: 'days', type: 'dateRange' },
        ],
      },
      { dataSources: [nothing], labels },
    );
    expect(screen.getByRole('group', { name: 'L-filters' })).toHaveTextContent(
      'pickL-chooseonedaysL-betweenL-reset-filters',
    );
    expect(await screen.findByText('L-empty')).toBeInTheDocument();
    expect(await screen.findByText('L-source gone')).toBeInTheDocument();
    for (const text of ['L-failed', 'L-retry', 'L-waiting x', 'L-options', 'L-type gauge']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getAllByRole('button', { name: 'L-refresh' }).length).toBeGreaterThan(0);
    // No default English string is left anywhere in the rendered tiles.
    for (const value of Object.values(defaultLabels)) {
      if (typeof value === 'string') expect(container.textContent).not.toContain(value);
    }
  });

  it('creates its own query client when none is passed', async () => {
    const query = vi.fn(async () => ({ value: 7 }));
    const source = defineDataSource({ id: 'seven', name: 'Seven', returns: 'scalar', query });
    render(
      <Dashboard
        dashboard={dashboardWith([
          { id: 'w1', type: 'kpi', queries: [{ slot: 'primary', dataSourceId: 'seven' }] },
        ])}
        widgetTypes={[kpi]}
        dataSources={[source]}
      />,
    );
    expect(await screen.findByText('$7')).toBeInTheDocument();
    await waitFor(() => expect(query).toHaveBeenCalledTimes(1));
  });
});

describe('<Dashboard> in edit mode', () => {
  const twoWidgets = () =>
    dashboardWith([
      {
        id: 'a',
        type: 'kpi',
        title: 'Alpha',
        queries: [{ slot: 'primary', dataSourceId: 'revenue', params: { storeId: 'a' } }],
      },
      {
        id: 'b',
        type: 'kpi',
        title: 'Beta',
        queries: [{ slot: 'primary', dataSourceId: 'revenue', params: { storeId: 'b' } }],
      },
    ]);

  it('edits, then saves the draft and returns to view mode', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onChange = vi.fn();
    const onModeChange = vi.fn();
    renderDashboard(twoWidgets(), { onSave, onChange, onModeChange });

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(onModeChange).toHaveBeenLastCalledWith('edit');
    expect(await screen.findByRole('button', { name: 'Move Alpha' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'Remove Alpha' }));
    expect(screen.queryByRole('article', { name: 'Alpha' })).not.toBeInTheDocument();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    const draft = onChange.mock.lastCall![0] as DashboardJson;
    expect(draft.widgets.map((widget) => widget.id)).toEqual(['b']);
    expect(draft.layout.lg.map((item) => item.i)).toEqual(['b']);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(draft);
    expect(onModeChange).toHaveBeenLastCalledWith('view');
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('cancel throws the draft away', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    renderDashboard(twoWidgets(), { onSave });
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(await screen.findByRole('button', { name: 'Remove Alpha' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('article', { name: 'Alpha' })).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('keeps the draft when saving fails', async () => {
    const user = userEvent.setup();
    let reject: (error: Error) => void = () => {};
    const onSave = vi.fn(() => new Promise<void>((_, fail) => (reject = fail)));
    renderDashboard(twoWidgets(), { onSave });
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(await screen.findByRole('button', { name: 'Remove Beta' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    reject(new Error('offline'));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save.");
    expect(screen.queryByRole('article', { name: 'Beta' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('undoes and redoes changes from the toolbar', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onSave = vi.fn();
    renderDashboard(twoWidgets(), { onChange, onSave });
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const undo = screen.getByRole('button', { name: 'Undo' });
    const redo = screen.getByRole('button', { name: 'Redo' });
    expect(undo).toBeDisabled();
    expect(redo).toBeDisabled();

    await user.click(await screen.findByRole('button', { name: 'Remove Alpha' }));
    await user.click(await screen.findByRole('button', { name: 'Remove Beta' }));
    expect(screen.queryAllByRole('article')).toHaveLength(0);

    await user.click(undo);
    expect(screen.getByRole('article', { name: 'Beta' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Alpha' })).not.toBeInTheDocument();
    expect(screen.getByText('Change undone')).toBeInTheDocument();
    await user.click(undo);
    expect(screen.getByRole('article', { name: 'Alpha' })).toBeInTheDocument();
    // Back to the saved dashboard: nothing left to undo, and no unsaved changes.
    expect(undo).toBeDisabled();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    expect((onChange.mock.lastCall![0] as DashboardJson).widgets).toHaveLength(2);

    await user.click(redo);
    expect(screen.queryByRole('article', { name: 'Alpha' })).not.toBeInTheDocument();
    expect(screen.getByText('Change redone')).toBeInTheDocument();

    // A new change after undoing clears what could be redone.
    await user.click(undo);
    await user.click(await screen.findByRole('button', { name: 'Remove Beta' }));
    expect(redo).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect((onSave.mock.lastCall![0] as DashboardJson).widgets.map((w) => w.id)).toEqual(['a']);
  });

  it('undoes with Ctrl+Z and redoes with Ctrl+Shift+Z or Ctrl+Y', async () => {
    const user = userEvent.setup();
    renderDashboard(twoWidgets());
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(await screen.findByRole('button', { name: 'Remove Alpha' }));
    await user.keyboard('{Control>}z{/Control}');
    expect(screen.getByRole('article', { name: 'Alpha' })).toBeInTheDocument();
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(screen.queryByRole('article', { name: 'Alpha' })).not.toBeInTheDocument();
    await user.keyboard('{Meta>}z{/Meta}');
    expect(screen.getByRole('article', { name: 'Alpha' })).toBeInTheDocument();
    await user.keyboard('{Control>}y{/Control}');
    expect(screen.queryByRole('article', { name: 'Alpha' })).not.toBeInTheDocument();
  });

  it("leaves Ctrl+Z alone in the host page's own fields", async () => {
    const user = userEvent.setup();
    const field = document.body.appendChild(document.createElement('input'));
    try {
      renderDashboard(twoWidgets());
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      await user.click(await screen.findByRole('button', { name: 'Remove Alpha' }));
      field.focus();
      await user.keyboard('{Control>}z{/Control}');
      expect(screen.queryByRole('article', { name: 'Alpha' })).not.toBeInTheDocument();
    } finally {
      field.remove();
    }
  });

  it('starts each editing session with an empty history', async () => {
    const user = userEvent.setup();
    renderDashboard(twoWidgets());
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(await screen.findByRole('button', { name: 'Remove Alpha' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await user.keyboard('{Control>}z{/Control}');
    expect(screen.getByRole('article', { name: 'Alpha' })).toBeInTheDocument();
  });

  it('follows a controlled mode', async () => {
    const user = userEvent.setup();
    const onModeChange = vi.fn();
    renderDashboard(twoWidgets(), { mode: 'edit', onModeChange });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onModeChange).toHaveBeenCalledWith('view');
    // The parent didn't switch modes, so the dashboard stays in edit mode.
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('can start in edit mode and hide the Edit button', async () => {
    const { unmount } = renderDashboard(twoWidgets(), { defaultMode: 'edit' });
    expect(await screen.findByRole('button', { name: 'Remove Alpha' })).toBeInTheDocument();
    unmount();
    renderDashboard(dashboardWith([]), { canEdit: false });
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('moves and resizes a tile from the keyboard and announces it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    // jsdom has no layout, so give the grid a desktop width (the `lg` breakpoint).
    using _width = stubWidth(1280);
    renderDashboard(twoWidgets(), { defaultMode: 'edit', onChange });
    const handle = await screen.findByRole('button', { name: 'Move Alpha' });
    expect(handle).toHaveAccessibleDescription(defaultLabels.keyboardHint);

    handle.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('Moved Alpha to column 2, row 1')).toBeInTheDocument();
    expect(onChange.mock.lastCall![0].layout.lg[0]).toEqual({ i: 'a', x: 1, y: 0, w: 4, h: 2 });

    await user.keyboard('{Shift>}{ArrowRight}{ArrowDown}{/Shift}');
    expect(screen.getByText('Resized Alpha to 5 by 3')).toBeInTheDocument();
    expect(onChange.mock.lastCall![0].layout.lg[0]).toEqual({ i: 'a', x: 1, y: 0, w: 5, h: 3 });
    expect(handle).toHaveFocus();

    // Already at the top: nothing changes and nothing new is announced.
    onChange.mockClear();
    await user.keyboard('{ArrowUp}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('announces keyboard changes with overridden labels', async () => {
    const user = userEvent.setup();
    using _width = stubWidth(1280);
    renderDashboard(twoWidgets(), {
      defaultMode: 'edit',
      labels: {
        keyboardHint: 'Pfeiltasten',
        widgetMoved: (title, column, row) => `${title} → ${column}/${row}`,
      },
    });
    const handle = await screen.findByRole('button', { name: 'Move Alpha' });
    expect(handle).toHaveAccessibleDescription('Pfeiltasten');
    handle.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('Alpha → 2/1')).toBeInTheDocument();
  });

  it('has no move handles outside edit mode', () => {
    renderDashboard(twoWidgets());
    expect(screen.queryByRole('button', { name: 'Move Alpha' })).not.toBeInTheDocument();
  });

  it('can remove a widget whose type is unknown', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderDashboard(dashboardWith([{ id: 'g', type: 'gauge', title: 'Old', queries: [] }]), {
      defaultMode: 'edit',
      onChange,
    });
    await user.click(await screen.findByRole('button', { name: 'Remove Old' }));
    expect(onChange.mock.lastCall![0].widgets).toEqual([]);
  });
});
