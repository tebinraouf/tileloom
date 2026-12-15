import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import {
  validateDashboard,
  type Dashboard as DashboardJson,
  type DashboardVariable,
} from '@tileloom/core';
import { Dashboard, type DashboardProps } from '../Dashboard';
import { defineWidgetType } from '../widget-type';

const kpi = defineWidgetType({
  type: 'kpi',
  name: 'KPI',
  inputs: { primary: { shapes: ['scalar'] } },
  component: () => <p>kpi</p>,
});

const empty: DashboardJson = { version: 2, title: 'Sales', layout: { lg: [] }, widgets: [] };

const region: DashboardVariable = {
  name: 'region',
  type: 'select',
  label: 'Region',
  options: [{ value: 'north', label: 'North' }, { value: 'south' }],
  default: 'north',
};
const period: DashboardVariable = {
  name: 'period',
  type: 'dateRange',
  default: { from: '2026-01-01', to: '2026-01-31' },
};
const search: DashboardVariable = { name: 'q', type: 'text', label: 'Search' };
const top: DashboardVariable = { name: 'top', type: 'number', default: 5 };

const withVariables = (...variables: DashboardVariable[]): DashboardJson => ({
  ...empty,
  variables,
});

/** A dashboard whose two widgets read `region`, one of them twice. */
const inUse: DashboardJson = {
  ...withVariables(region, search),
  layout: {
    lg: [
      { i: 'a', x: 0, y: 0, w: 3, h: 2 },
      { i: 'b', x: 3, y: 0, w: 3, h: 2 },
    ],
  },
  widgets: [
    {
      id: 'a',
      type: 'kpi',
      queries: [
        {
          slot: 'primary',
          dataSourceId: 'orders',
          params: { region: { $var: 'region' }, again: { $var: 'region' } },
        },
      ],
    },
    {
      id: 'b',
      type: 'kpi',
      queries: [{ slot: 'primary', dataSourceId: 'orders', params: { area: { $var: 'region' } } }],
    },
  ],
};

function renderEditor(dashboard: DashboardJson = empty, props: Partial<DashboardProps> = {}) {
  const onChange = vi.fn();
  const onSave = vi.fn();
  const onVariablesChange = vi.fn();
  const view = render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[kpi]}
      dataSources={[]}
      defaultMode="edit"
      onChange={onChange}
      onSave={onSave}
      onVariablesChange={onVariablesChange}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      {...props}
    />,
  );
  return { onChange, onSave, onVariablesChange, user: userEvent.setup(), ...view };
}

type User = ReturnType<typeof userEvent.setup>;

const filtersButton = () => screen.getByRole('button', { name: 'Edit filters' });

async function openFilters(user: User) {
  await user.click(filtersButton());
  return within(await screen.findByRole('dialog', { name: 'Edit filters' }));
}

const closed = () =>
  waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit filters' })).toBeNull());

/** The card of the filter with this heading. */
const card = (dialog: ReturnType<typeof within>, name: string) =>
  within(dialog.getByRole('group', { name }));

const savedVariables = (onChange: ReturnType<typeof vi.fn>) =>
  (onChange.mock.lastCall![0] as DashboardJson).variables;

describe('the Edit filters button', () => {
  it('sits between Add widget and Dashboard settings', () => {
    renderEditor();
    const names = screen.getAllByRole('button').map((button) => button.textContent || button.title);
    expect(names).toEqual([
      'Undo',
      'Redo',
      'Add widget',
      'Edit filters',
      'Dashboard settings',
      'Cancel',
      'Save',
    ]);
  });

  it('is there without widget types, widgets or filters, and only while editing', async () => {
    const { user } = renderEditor(empty, { widgetTypes: [] });
    expect(filtersButton()).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Edit filters' })).toBeNull();
  });

  it('is disabled while the dashboard is saving', async () => {
    const { user } = renderEditor(empty, { onSave: () => new Promise(() => {}) });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(filtersButton()).toBeDisabled();
  });

  it('is busy while the dialog loads, then opens it', async () => {
    renderEditor();
    expect(filtersButton()).not.toHaveAttribute('aria-busy');
    fireEvent.click(filtersButton());
    expect(filtersButton()).toHaveAttribute('aria-busy', 'true');
    // A second press while it loads changes nothing.
    fireEvent.click(filtersButton());
    expect(screen.queryByRole('dialog', { name: 'Edit filters' })).toBeNull();
    await screen.findByRole('dialog', { name: 'Edit filters' });
    expect(screen.getAllByRole('dialog', { name: 'Edit filters' })).toHaveLength(1);
    expect(filtersButton()).not.toHaveAttribute('aria-busy');
  });

  it('opens nothing when editing stopped before the dialog arrived', async () => {
    const props = {
      dashboard: empty,
      widgetTypes: [kpi],
      dataSources: [],
      queryClient: new QueryClient(),
    };
    const { rerender } = render(<Dashboard {...props} mode="edit" />);
    fireEvent.click(filtersButton());
    rerender(<Dashboard {...props} mode="view" />);
    // Long enough for the import to settle.
    await new Promise((resolve) => setTimeout(resolve, 50));
    rerender(<Dashboard {...props} mode="edit" />);
    expect(screen.queryByRole('dialog', { name: 'Edit filters' })).toBeNull();
    expect(filtersButton()).not.toHaveAttribute('aria-busy');
  });
});

describe('the Edit filters dialog', () => {
  it('says so when the dashboard has no filters, and saving then changes nothing', async () => {
    const { user, onChange } = renderEditor();
    const dialog = await openFilters(user);
    expect(dialog.getByText('This dashboard has no filters yet.')).toBeInTheDocument();
    expect(dialog.queryByRole('group')).toBeNull();
    expect(dialog.getByRole('status')).toHaveTextContent(/^$/);
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByText('Unsaved changes')).toBeNull();
  });

  it('shows one card per filter, in order, filled in from the dashboard', async () => {
    const { user } = renderEditor(withVariables(region, period, search, top));
    const dialog = await openFilters(user);
    expect(dialog.queryByText('This dashboard has no filters yet.')).toBeNull();
    expect(dialog.getAllByRole('group').map((group) => group.getAttribute('aria-label'))).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(
      dialog.getAllByRole('group').map((group) => group.querySelector('legend')!.textContent),
    ).toEqual(['Region', 'period', 'Search', 'top']);

    const first = card(dialog, 'Region');
    expect(first.getByLabelText('Label')).toHaveValue('Region');
    expect(first.getByLabelText('Label').closest('form')).toHaveAttribute('novalidate');
    expect(first.getByLabelText('Label')).toHaveAccessibleDescription(
      'What viewers see. Leave it empty to show the name.',
    );
    expect(first.getByLabelText('Type')).toHaveValue('select');
    expect(
      within(first.getByLabelText('Type'))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Text', 'Number', 'Dropdown', 'Date range']);
    expect(first.getByLabelText('Choices')).toHaveValue('north = North\nsouth');
    expect(first.getByLabelText('Choices')).toHaveAccessibleDescription(
      'One per line. To show viewers different text, add it after an equals sign, as in "north = North".',
    );
    expect(first.getByLabelText('Name')).toHaveValue('region');
    expect(first.getByLabelText('Name')).toBeRequired();
    expect(first.getByLabelText('Name')).not.toHaveAttribute('readonly');
    expect(first.getByLabelText('Default')).toHaveValue('north');
    expect(
      within(first.getByLabelText('Default'))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['No default', 'North', 'south']);
    expect(first.getByLabelText('Default')).toHaveAccessibleDescription(
      'Without a default, widgets that read this filter wait until a viewer sets it.',
    );

    const dates = card(dialog, 'period');
    expect(dates.getByLabelText('Default, from')).toHaveValue('2026-01-01');
    expect(dates.getByLabelText('Default, to')).toHaveValue('2026-01-31');
    expect(dates.getByLabelText('Default, to')).toHaveAttribute('type', 'date');
    expect(dates.queryByLabelText('Choices')).toBeNull();

    expect(card(dialog, 'Search').getByLabelText('Default')).toHaveValue('');
    expect(card(dialog, 'Search').getByLabelText('Default')).not.toHaveAccessibleDescription();
    expect(card(dialog, 'top').getByLabelText('Default')).toHaveValue(5);
    expect(card(dialog, 'top').getByLabelText('Default')).toHaveAttribute('type', 'number');
  });

  it('adds a filter, moves focus to its label and says so each time', async () => {
    const { user } = renderEditor(withVariables({ name: 'filter1', type: 'text' }));
    const dialog = await openFilters(user);
    await user.click(dialog.getByRole('button', { name: 'Add filter' }));
    const added = card(dialog, 'filter2');
    expect(added.getByLabelText('Label')).toHaveFocus();
    expect(added.getByLabelText('Type')).toHaveValue('text');
    expect(added.getByLabelText('Default')).toHaveValue('');
    const said = dialog.getByText('Filter added');
    expect(dialog.getByRole('status')).toContainElement(said);

    await user.click(dialog.getByRole('button', { name: 'Add filter' }));
    expect(card(dialog, 'filter3').getByLabelText('Label')).toHaveFocus();
    // A new node, so the same message is spoken again.
    expect(dialog.getByText('Filter added')).not.toBe(said);
  });

  it('names a card by its label as it is typed, then its name, then a placeholder', async () => {
    const { user } = renderEditor();
    const dialog = await openFilters(user);
    await user.click(dialog.getByRole('button', { name: 'Add filter' }));
    await user.type(dialog.getByLabelText('Label'), 'Team');
    expect(dialog.getByRole('group', { name: 'Team' })).toBeInTheDocument();
    await user.clear(dialog.getByLabelText('Label'));
    expect(dialog.getByRole('group', { name: 'filter1' })).toBeInTheDocument();
    await user.clear(dialog.getByLabelText('Name'));
    expect(dialog.getByRole('group', { name: 'New filter' })).toBeInTheDocument();
  });

  it('saves as one change that reaches the host and that undo takes back', async () => {
    const { user, onChange, onSave, onVariablesChange } = renderEditor(empty);
    const dialog = await openFilters(user);
    await user.click(dialog.getByRole('button', { name: 'Add filter' }));
    await user.type(dialog.getByLabelText('Label'), '  Region ');
    await user.selectOptions(dialog.getByLabelText('Type'), 'Dropdown');
    await user.type(dialog.getByLabelText('Choices'), 'north = North{Enter}south');
    await user.clear(dialog.getByLabelText('Name'));
    await user.type(dialog.getByLabelText('Name'), 'region');
    await user.selectOptions(dialog.getByLabelText('Default'), 'North');
    await user.click(dialog.getByRole('button', { name: 'Add filter' }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();

    const variables = [
      {
        name: 'region',
        type: 'select',
        label: 'Region',
        options: [{ value: 'north', label: 'North' }, { value: 'south' }],
        default: 'north',
      },
      { name: 'filter1', type: 'text' },
    ];
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ ...empty, variables });
    expect(validateDashboard(onChange.mock.lastCall![0]).ok).toBe(true);
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    expect(screen.getByText('Filters updated').parentElement).toHaveAttribute(
      'aria-live',
      'polite',
    );
    // The bar reads the draft, so it is there at once.
    expect(screen.getByRole('group', { name: 'Filters' })).toBeInTheDocument();
    expect(onVariablesChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onChange).toHaveBeenLastCalledWith(empty);
    expect(screen.queryByRole('group', { name: 'Filters' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Redo' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ ...empty, variables });
  });

  it('saves with Enter in a single-line input, and Enter in Choices adds a line', async () => {
    const { user, onChange } = renderEditor(withVariables(region));
    const dialog = await openFilters(user);
    await user.type(dialog.getByLabelText('Choices'), '{Enter}east');
    expect(screen.getByRole('dialog', { name: 'Edit filters' })).toBeInTheDocument();
    await user.type(dialog.getByLabelText('Label'), '{Enter}');
    await closed();
    expect(savedVariables(onChange)).toEqual([
      { ...region, options: [...(region as { options: unknown[] }).options, { value: 'east' }] },
    ]);
  });

  it('treats a save with nothing changed as a cancel, even after typing and undoing it', async () => {
    const { user, onChange } = renderEditor(withVariables(region, period));
    const dialog = await openFilters(user);
    await user.type(card(dialog, 'Region').getByLabelText('Label'), 's{Backspace}');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByText('Filters updated')).toBeNull();
  });

  it('writes back a filter the author left alone exactly as it was, unknown keys included', async () => {
    const odd = {
      name: 'odd',
      type: 'text',
      label: ' padded ',
      options: [{ value: 'stray' }],
      team: 'sales',
    } as unknown as DashboardVariable;
    const { user, onChange } = renderEditor(
      withVariables(odd, { ...region, team: 'ops' } as never),
    );
    const dialog = await openFilters(user);
    await user.type(card(dialog, 'Region').getByLabelText('Label'), 's');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(savedVariables(onChange)).toEqual([odd, { ...region, label: 'Regions', team: 'ops' }]);
  });

  it('discards everything on Cancel and on Escape, and starts fresh the next time', async () => {
    const { user, onChange } = renderEditor(withVariables(search));
    let dialog = await openFilters(user);
    await user.type(card(dialog, 'Search').getByLabelText('Label'), ' box');
    await user.click(dialog.getByRole('button', { name: 'Add filter' }));
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await closed();

    dialog = await openFilters(user);
    expect(dialog.getAllByRole('group')).toHaveLength(1);
    expect(card(dialog, 'Search').getByLabelText('Label')).toHaveValue('Search');
    expect(dialog.getByRole('status')).toHaveTextContent(/^$/);
    await user.click(card(dialog, 'Search').getByRole('button', { name: 'Remove' }));
    // What the browser does on Escape.
    screen.getByRole<HTMLDialogElement>('dialog', { name: 'Edit filters' }).close();
    await closed();
    expect(onChange).not.toHaveBeenCalled();
    expect((await openFilters(user)).getAllByRole('group')).toHaveLength(1);
  });

  it('removes a filter and moves focus to the next card, the previous one, then Add filter', async () => {
    const { user, onChange } = renderEditor(withVariables(region, period, search));
    const dialog = await openFilters(user);
    await user.click(card(dialog, 'period').getByRole('button', { name: 'Remove' }));
    expect(dialog.getByRole('group', { name: 'Search' })).toHaveFocus();
    expect(dialog.getByRole('status')).toHaveTextContent('Removed period');

    await user.click(card(dialog, 'Search').getByRole('button', { name: 'Remove' }));
    expect(dialog.getByRole('group', { name: 'Region' })).toHaveFocus();
    await user.click(card(dialog, 'Region').getByRole('button', { name: 'Remove' }));
    expect(dialog.getByRole('button', { name: 'Add filter' })).toHaveFocus();
    expect(dialog.getByRole('status')).toHaveTextContent('Removed Region');
    expect(dialog.getByText('This dashboard has no filters yet.')).toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    // The key goes; it isn't left as an empty list.
    expect(onChange).toHaveBeenLastCalledWith(empty);
    expect(onChange.mock.lastCall![0]).not.toHaveProperty('variables');
    expect(screen.queryByRole('group', { name: 'Filters' })).toBeNull();
  });

  it('fixes the name and type of a filter that widgets read, and still lets it go', async () => {
    const { user, onChange } = renderEditor(inUse);
    const dialog = await openFilters(user);
    const locked = card(dialog, 'Region');
    const why = "2 widgets read this filter, so its name and type can't be changed here.";
    expect(locked.getByLabelText('Name')).toHaveAttribute('readonly');
    expect(locked.getByLabelText('Name')).toHaveAccessibleDescription(why);
    expect(locked.getByLabelText('Type')).toHaveAttribute('readonly');
    expect(locked.getByLabelText('Type')).toHaveValue('Dropdown');
    expect(locked.getByLabelText('Type')).toHaveAccessibleDescription(why);
    expect(locked.getByLabelText('Type')).toBeEnabled();
    // A filter nothing reads stays fully editable.
    expect(card(dialog, 'Search').getByLabelText('Name')).not.toHaveAttribute('readonly');
    expect(card(dialog, 'Search').getByLabelText('Type')).toHaveValue('text');

    await user.type(locked.getByLabelText('Label'), 's');
    await user.type(locked.getByLabelText('Choices'), '{Enter}east');
    await user.selectOptions(locked.getByLabelText('Default'), 'east');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(savedVariables(onChange)![0]).toEqual({
      ...region,
      label: 'Regions',
      options: [{ value: 'north', label: 'North' }, { value: 'south' }, { value: 'east' }],
      default: 'east',
    });

    const again = await openFilters(user);
    await user.click(card(again, 'Regions').getByRole('button', { name: 'Remove' }));
    await user.click(again.getByRole('button', { name: 'Save' }));
    await closed();
    expect(savedVariables(onChange)).toEqual([search]);
    // The widgets keep their bindings.
    expect((onChange.mock.lastCall![0] as DashboardJson).widgets).toEqual(inUse.widgets);
  });

  it('says "1 widget reads" for one', async () => {
    const { user } = renderEditor({ ...inUse, widgets: [inUse.widgets[1]!] });
    const dialog = await openFilters(user);
    expect(card(dialog, 'Region').getByLabelText('Name')).toHaveAccessibleDescription(
      "1 widget reads this filter, so its name and type can't be changed here.",
    );
  });

  it('clears the default when the type changes and remembers the choices', async () => {
    const { user, onChange } = renderEditor(withVariables(region));
    const dialog = await openFilters(user);
    const only = card(dialog, 'Region');
    await user.type(only.getByLabelText('Choices'), '{Enter}east');
    await user.selectOptions(only.getByLabelText('Type'), 'Number');
    expect(only.queryByLabelText('Choices')).toBeNull();
    expect(only.getByLabelText('Default')).toHaveValue(null);
    expect(only.getByLabelText('Default')).toHaveAccessibleDescription(
      'Without a default, widgets that read this filter wait until a viewer sets it.',
    );
    await user.selectOptions(only.getByLabelText('Type'), 'Dropdown');
    expect(only.getByLabelText('Choices')).toHaveValue('north = North\nsouth\neast');
    expect(only.getByLabelText('Default')).toHaveValue('');
    await user.selectOptions(only.getByLabelText('Type'), 'Date range');
    expect(only.getByLabelText('Default, from')).toHaveValue('');
    await user.selectOptions(only.getByLabelText('Type'), 'Text');
    await user.type(only.getByLabelText('Default'), ' tea ');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(savedVariables(onChange)).toEqual([
      { name: 'region', type: 'text', label: 'Region', default: ' tea ' },
    ]);
  });

  it('saves no default once the line it pointed at is gone from Choices', async () => {
    const { user, onChange } = renderEditor(withVariables(region));
    const dialog = await openFilters(user);
    await user.clear(dialog.getByLabelText('Choices'));
    await user.type(dialog.getByLabelText('Choices'), 'south');
    expect(dialog.getByLabelText('Default')).toHaveValue('');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(savedVariables(onChange)).toEqual([
      { name: 'region', type: 'select', label: 'Region', options: [{ value: 'south' }] },
    ]);
  });

  it('saves number and date range defaults', async () => {
    const { user, onChange } = renderEditor(
      withVariables(top, { name: 'period', type: 'dateRange' }),
    );
    const dialog = await openFilters(user);
    await user.clear(card(dialog, 'top').getByLabelText('Default'));
    await user.type(card(dialog, 'top').getByLabelText('Default'), '0');
    fireEvent.change(dialog.getByLabelText('Default, from'), { target: { value: '2026-03-01' } });
    fireEvent.change(dialog.getByLabelText('Default, to'), { target: { value: '2026-03-31' } });
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(savedVariables(onChange)).toEqual([
      { name: 'top', type: 'number', default: 0 },
      { name: 'period', type: 'dateRange', default: { from: '2026-03-01', to: '2026-03-31' } },
    ]);
  });

  it('shows choices set in code read-only and saves them untouched', async () => {
    const options = [
      { value: 'a=b', label: 'Equals' },
      { value: 'plain', label: '' },
    ];
    const coded: DashboardVariable = { name: 'region', type: 'select', options };
    const { user, onChange } = renderEditor(withVariables(coded));
    const dialog = await openFilters(user);
    expect(dialog.getByLabelText('Choices')).toHaveAttribute('readonly');
    expect(dialog.getByLabelText('Choices')).toHaveAccessibleDescription(
      "These choices were set in code and can't be edited here.",
    );
    expect(
      within(dialog.getByLabelText('Default'))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['No default', 'Equals', '']);
    await user.selectOptions(dialog.getByLabelText('Default'), 'a=b');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(savedVariables(onChange)).toEqual([{ ...coded, default: 'a=b' }]);
  });

  it('shows no errors until Save fails, then points at them and follows each change', async () => {
    const { user, onChange } = renderEditor(withVariables(region, search));
    const dialog = await openFilters(user);
    const first = card(dialog, 'Region');
    await user.clear(first.getByLabelText('Choices'));
    await user.type(first.getByLabelText('Choices'), 'a{Enter}a');
    await user.clear(card(dialog, 'Search').getByLabelText('Name'));
    await user.type(card(dialog, 'Search').getByLabelText('Name'), 'region');
    expect(dialog.queryByText('Another filter has this name.')).toBeNull();
    expect(first.getByLabelText('Choices')).not.toHaveAttribute('aria-invalid');

    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('dialog', { name: 'Edit filters' })).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(dialog.getByRole('status')).toHaveTextContent('Fix 2 fields to continue.');
    // The first invalid control in the order they are read.
    expect(first.getByLabelText('Choices')).toHaveFocus();
    expect(first.getByLabelText('Choices')).toBeInvalid();
    expect(first.getByLabelText('Choices')).toHaveAccessibleDescription(
      'One per line. To show viewers different text, add it after an equals sign, as in "north = North". "a" is listed more than once.',
    );
    const second = card(dialog, 'Search');
    expect(second.getByLabelText('Name')).toBeInvalid();
    expect(second.getByLabelText('Name')).toHaveAccessibleDescription(
      'Another filter has this name.',
    );
    expect(first.getByLabelText('Name')).not.toHaveAttribute('aria-invalid');

    await user.type(first.getByLabelText('Choices'), 'b');
    expect(first.getByLabelText('Choices')).not.toHaveAttribute('aria-invalid');
    expect(dialog.queryByText('"a" is listed more than once.')).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(dialog.getByRole('status')).toHaveTextContent('Fix 1 field to continue.');
    expect(second.getByLabelText('Name')).toHaveFocus();
    await user.type(second.getByLabelText('Name'), '2');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(savedVariables(onChange)!.map((variable) => variable.name)).toEqual([
      'region',
      'region2',
    ]);
  });

  it.each([
    ['', 'Required'],
    [
      '2nd place',
      'Start with a letter, then use letters, digits or underscores, 64 characters at most.',
    ],
    [
      ' padded',
      'Start with a letter, then use letters, digits or underscores, 64 characters at most.',
    ],
  ])('refuses the name %j', async (name, message) => {
    const { user } = renderEditor(withVariables(search));
    const dialog = await openFilters(user);
    await user.clear(dialog.getByLabelText('Name'));
    if (name) await user.type(dialog.getByLabelText('Name'), name);
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(dialog.getByLabelText('Name')).toHaveAccessibleDescription(message);
    expect(dialog.getByLabelText('Name')).toHaveFocus();
  });

  it.each([
    ['', 'Enter between 1 and 200 choices.'],
    ['= North', 'Each line needs a value before the equals sign.'],
  ])('refuses the choices %j', async (choices, message) => {
    const { user } = renderEditor(withVariables(region));
    const dialog = await openFilters(user);
    await user.clear(dialog.getByLabelText('Choices'));
    if (choices) await user.type(dialog.getByLabelText('Choices'), choices);
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(dialog.getByText(message)).toBeInTheDocument();
    expect(dialog.getByLabelText('Choices')).toBeInvalid();
  });

  it('refuses half a date range and one that ends before it starts, on both inputs', async () => {
    const { user, onChange } = renderEditor(withVariables(period));
    const dialog = await openFilters(user);
    const from = dialog.getByLabelText('Default, from');
    const to = dialog.getByLabelText('Default, to');
    fireEvent.change(to, { target: { value: '' } });
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(dialog.getByRole('status')).toHaveTextContent('Fix 1 field to continue.');
    expect(from).toHaveFocus();
    for (const input of [from, to]) {
      expect(input).toBeInvalid();
      expect(input).toHaveAccessibleDescription(
        expect.stringContaining('Choose both a start and an end date'),
      );
    }
    fireEvent.change(to, { target: { value: '2025-12-31' } });
    expect(to).toHaveAccessibleDescription(
      expect.stringContaining('The start date must be on or before the end date'),
    );
    fireEvent.change(from, { target: { value: '' } });
    fireEvent.change(to, { target: { value: '' } });
    expect(from).not.toHaveAttribute('aria-invalid');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(savedVariables(onChange)).toEqual([{ name: 'period', type: 'dateRange' }]);
  });

  it('stops at 50 filters and says why when Add filter is pressed', async () => {
    const fifty = Array.from({ length: 50 }, (_, index): DashboardVariable => ({
      name: `f${index}`,
      type: 'text',
    }));
    const { user } = renderEditor(withVariables(...fifty.slice(1)));
    const dialog = await openFilters(user);
    const add = dialog.getByRole('button', { name: 'Add filter' });
    expect(add).toHaveAttribute('aria-disabled', 'false');
    await user.click(add);
    expect(add).toHaveAttribute('aria-disabled', 'true');
    expect(add).toBeEnabled();
    expect(dialog.getAllByRole('group')).toHaveLength(50);
    add.focus();
    await user.keyboard('{Enter}');
    expect(dialog.getAllByRole('group')).toHaveLength(50);
    expect(add).toHaveFocus();
    expect(dialog.getByRole('status')).toHaveTextContent('A dashboard takes up to 50 filters.');
  });

  it('takes its strings from labels, with the English ones for the rest', async () => {
    const { user } = renderEditor(withVariables(search), {
      labels: {
        editFilters: 'Modifier les filtres',
        cancel: 'Annuler',
        filterEditor: { add: 'Ajouter un filtre', typeSelect: 'Liste déroulante' },
      },
    });
    await user.click(screen.getByRole('button', { name: 'Modifier les filtres' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Modifier les filtres' }));
    expect(dialog.getByRole('button', { name: 'Ajouter un filtre' })).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Annuler' })).toBeInTheDocument();
    expect(dialog.getByRole('option', { name: 'Liste déroulante' })).toBeInTheDocument();
    expect(dialog.getByRole('option', { name: 'Date range' })).toBeInTheDocument();
  });

  it('does not submit a form the host wraps the dashboard in', async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const user = userEvent.setup();
    render(
      <form onSubmit={onSubmit}>
        <Dashboard dashboard={empty} widgetTypes={[kpi]} dataSources={[]} defaultMode="edit" />
      </form>,
    );
    const dialog = await openFilters(user);
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await closed();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('renders what a dashboard says as text', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const { user } = renderEditor(
      withVariables({
        name: 'region',
        type: 'select',
        label: hostile,
        options: [{ value: hostile, label: hostile }],
      }),
    );
    const dialog = await openFilters(user);
    expect(dialog.getByRole('group', { name: hostile })).toBeInTheDocument();
    expect(dialog.getByLabelText('Choices')).toHaveValue(`${hostile} = ${hostile}`);
    expect(document.querySelector('img')).toBeNull();
  });
});
