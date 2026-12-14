import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import type { Dashboard as DashboardJson, DashboardVariable } from '@tileloom/core';
import { Dashboard, type DashboardProps } from '../Dashboard';
import type { InputProps } from '../input-components';
import { hostInputs, NumberInput, Radios, TextInput } from '../test/host-inputs';
import { defineWidgetType } from '../widget-type';

// The Edit filters and dashboard settings dialogs with the host's input components
// (decisions 191 and 200). Their text and number boxes are the host's, and in Edit filters the
// Type and Default dropdowns and the default dates too. Choices and Auto-refresh stay built-in.

const kpi = defineWidgetType({
  type: 'kpi',
  name: 'KPI',
  inputs: { primary: { shapes: ['scalar'] } },
  component: () => <p>kpi</p>,
});

const region: DashboardVariable = {
  name: 'region',
  type: 'select',
  label: 'Region',
  options: [{ value: 'north', label: 'North' }, { value: 'south' }],
};
const top: DashboardVariable = { name: 'top', type: 'number', label: 'Top', default: 5 };
const span: DashboardVariable = { name: 'span', type: 'dateRange' };
const search: DashboardVariable = { name: 'q', type: 'text', label: 'Search' };

/** `region` is read by a widget, so its name and type can't change. */
const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  variables: [region, top, span, search],
  layout: { lg: [{ i: 'a', x: 0, y: 0, w: 3, h: 2 }] },
  widgets: [
    {
      id: 'a',
      type: 'kpi',
      queries: [{ slot: 'primary', dataSourceId: 'orders', params: { r: { $var: 'region' } } }],
    },
  ],
};

async function renderEditor(props: Partial<DashboardProps> = {}) {
  const onChange = vi.fn();
  const all: DashboardProps = {
    dashboard,
    widgetTypes: [kpi],
    dataSources: [],
    defaultMode: 'edit',
    onChange,
    inputComponents: hostInputs,
    queryClient: new QueryClient(),
    ...props,
  };
  const view = render(<Dashboard {...all} />);
  // The wizard's chunk, then the host-input frame it starts loading.
  await act(() => vi.dynamicImportSettled());
  await act(() => vi.dynamicImportSettled());
  const rerender = (next: Partial<DashboardProps>) =>
    view.rerender(<Dashboard {...all} {...next} />);
  return { onChange, rerender, user: userEvent.setup() };
}

async function openFilters(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Edit filters' }));
  return screen.findByRole('dialog', { name: 'Edit filters' });
}

describe('Edit filters with inputComponents', () => {
  it("draws the boxes, dropdowns and dates with the host's components and keeps Choices", async () => {
    const { user } = await renderEditor();
    const dialog = await openFilters(user);
    const cards = within(dialog).getAllByRole('group');
    const [regionCard, topCard, spanCard, searchCard] = cards.map((card) => within(card));

    // In use: Type and Name are the text component, read-only.
    expect(regionCard!.getByRole('textbox', { name: 'Label' })).toHaveAttribute(
      'data-host',
      'text',
    );
    const type = regionCard!.getByRole('textbox', { name: 'Type' });
    expect(type).toHaveAttribute('data-host', 'text');
    expect(type).toHaveAttribute('readonly');
    expect(type).toHaveValue('Dropdown');
    expect(regionCard!.getByRole('textbox', { name: 'Name' })).toHaveAttribute('readonly');
    expect(regionCard!.getByRole('textbox', { name: 'Choices' })).not.toHaveAttribute('data-host');
    expect(regionCard!.getByRole('radiogroup', { name: 'Default' })).toHaveAttribute(
      'data-host',
      'select',
    );

    // Not in use: the Type dropdown is the select component, Name is editable.
    expect(topCard!.getByRole('radiogroup', { name: 'Type' })).toHaveAttribute(
      'data-host',
      'select',
    );
    expect(topCard!.getByRole('textbox', { name: 'Name' })).not.toHaveAttribute('readonly');
    expect(topCard!.getByLabelText('Default')).toHaveAttribute('data-host', 'number');
    expect(topCard!.getByLabelText('Default')).toHaveValue('5');
    // Without a `date` component the dates stay native, though there is a `text` one.
    expect(spanCard!.getByLabelText('Default, from')).not.toHaveAttribute('data-host');
    expect(spanCard!.getByLabelText('Default, to')).toHaveAttribute('type', 'date');
    expect(searchCard!.getByLabelText('Default')).toHaveAttribute('data-host', 'text');
    // The first host input gets focus when the dialog opens.
    expect(regionCard!.getByRole('textbox', { name: 'Label' })).toHaveFocus();
  });

  it("tells each component its field's type", async () => {
    const seen: InputProps[] = [];
    const Box = (props: InputProps<'text' | 'number'>) => {
      seen.push(props);
      switch (props.kind) {
        case 'text':
          return <TextInput {...props} />;
        case 'number':
          return <NumberInput {...props} />;
      }
      return null;
    };
    const { user } = await renderEditor({ inputComponents: { text: Box, number: Box } });
    await openFilters(user);
    const labels = seen.filter((props) => props.field.label === 'Label');
    expect(labels.length).toBeGreaterThan(0);
    for (const props of labels) expect(props.kind).toBe('text');
    const defaults = seen.filter((props) => props.field.label === 'Default');
    expect(defaults.some((props) => props.kind === 'number')).toBe(true);
    for (const props of defaults) expect(props.kind).toBe(props.field.kind);
  });

  it('saves what was typed into the host components, and focuses the first error', async () => {
    const { user, onChange } = await renderEditor();
    const dialog = within(await openFilters(user));
    const topCard = within(dialog.getAllByRole('group')[1]!);
    await user.clear(topCard.getByLabelText('Default'));
    await user.type(topCard.getByLabelText('Default'), '12');
    await user.clear(topCard.getByRole('textbox', { name: 'Name' }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(topCard.getByRole('textbox', { name: 'Name' })).toHaveFocus();
    expect(topCard.getByRole('textbox', { name: 'Name' })).toHaveAttribute('aria-invalid', 'true');
    await user.type(topCard.getByRole('textbox', { name: 'Name' }), 'limit');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        variables: expect.arrayContaining([
          { name: 'limit', type: 'number', label: 'Top', default: 12 },
        ]),
      }),
    );
  });

  it('keeps the built-in inputs without inputComponents', async () => {
    const { user } = await renderEditor({ inputComponents: undefined });
    const dialog = within(await openFilters(user));
    expect(dialog.getAllByRole('textbox', { name: 'Label' })[0]).not.toHaveAttribute('data-host');
  });
});

/** A date component as a host would write one. */
function DateInput({ value, onChange, onBlur, controlProps }: InputProps<'text'>) {
  return (
    <input
      {...controlProps}
      data-host="date"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
    />
  );
}

function Broken(): ReactElement {
  throw new Error('needs a provider');
}

/** The props each card's dropdowns were last given, by field label and card. */
function spySelect() {
  const seen: InputProps<'select'>[] = [];
  const Select = (props: InputProps<'select'>) => {
    seen.push(props);
    return <Radios {...props} />;
  };
  return {
    seen,
    Select,
    last: (label: string) => seen.filter((p) => p.field.label === label).at(-1)!,
  };
}

describe('the dropdowns and dates of Edit filters with inputComponents', () => {
  it('give the select component the visible texts, and store the value behind the one picked', async () => {
    const { seen, Select } = spySelect();
    const { user, onChange } = await renderEditor({
      inputComponents: { ...hostInputs, select: Select },
    });
    const dialog = within(await openFilters(user));
    const types = seen.filter((props) => props.field.label === 'Type');
    expect(types.at(-1)!.field).toMatchObject({
      key: 'type',
      kind: 'select',
      choices: ['Text', 'Number', 'Dropdown', 'Date range'],
      required: true,
    });
    expect(types.map((props) => props.value)).toEqual(
      expect.arrayContaining(['Number', 'Date range', 'Text']),
    );
    const defaults = seen.filter((props) => props.field.label === 'Default');
    expect(defaults.at(-1)!.field).toMatchObject({
      key: 'value',
      kind: 'select',
      choices: ['North', 'south'],
      required: false,
      description: 'Without a default, widgets that read this filter wait until a viewer sets it.',
    });
    expect(defaults.at(-1)!.value).toBeNull();

    const regionCard = within(dialog.getAllByRole('group')[0]!);
    const regionDefault = within(regionCard.getByRole('radiogroup', { name: 'Default' }));
    await user.click(regionDefault.getByRole('radio', { name: 'North' }));
    expect(regionDefault.getByRole('radio', { name: 'North' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        variables: expect.arrayContaining([{ ...region, default: 'north' }]),
      }),
    );
  });

  it('clear the Default on "none" and ignore "none" on Type', async () => {
    const { seen, last, Select } = spySelect();
    const { user, onChange } = await renderEditor({
      inputComponents: { ...hostInputs, select: Select },
      dashboard: { ...dashboard, variables: [{ ...region, default: 'south' }, top, span, search] },
    });
    const dialog = within(await openFilters(user));
    const regionCard = within(dialog.getAllByRole('group')[0]!);
    expect(last('Default').value).toBe('south');
    await user.click(regionCard.getByRole('button', { name: 'None' }));
    expect(last('Default').value).toBeNull();

    const group = within(dialog.getAllByRole('group')[1]!).getByRole('radiogroup', {
      name: 'Type',
    });
    const topType = () => seen.filter((props) => props.controlProps.id === group.id).at(-1)!;
    expect(topType().value).toBe('Number');
    act(() => topType().onChange(null));
    expect(topType().value).toBe('Number');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ variables: [region, top, span, search] }),
    );
  });

  it('change the type from the select component and give the new Default the component too', async () => {
    const { user, onChange } = await renderEditor();
    const dialog = within(await openFilters(user));
    const topCard = within(dialog.getAllByRole('group')[1]!);
    const dropdown = topCard.getByRole('radio', { name: 'Dropdown' });
    await user.click(dropdown);
    expect(dropdown).toHaveFocus();
    expect(topCard.getByRole('textbox', { name: 'Choices' }).tagName).toBe('TEXTAREA');
    // No choices yet: the component offers none.
    const defaults = within(topCard.getByRole('radiogroup', { name: 'Default' }));
    expect(defaults.queryAllByRole('radio')).toHaveLength(0);
    await user.type(topCard.getByRole('textbox', { name: 'Choices' }), '1 = One{enter}2 = Two');
    await user.click(defaults.getByRole('radio', { name: 'Two' }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        variables: expect.arrayContaining([
          {
            name: 'top',
            type: 'select',
            label: 'Top',
            options: [
              { value: '1', label: 'One' },
              { value: '2', label: 'Two' },
            ],
            default: '2',
          },
        ]),
      }),
    );
  });

  it('keep the Default when the type already chosen is picked again', async () => {
    const dated = { ...span, default: { from: '2026-01-01', to: '2026-01-31' } };
    const { user, onChange } = await renderEditor({
      dashboard: { ...dashboard, variables: [region, top, dated, search] },
    });
    const dialog = within(await openFilters(user));
    const [, topCard, spanCard] = dialog.getAllByRole('group').map((card) => within(card));
    const number = topCard!.getByRole('radio', { name: 'Number' });
    expect(number).toHaveAttribute('aria-checked', 'true');
    await user.click(number);
    expect(topCard!.getByLabelText('Default')).toHaveValue('5');
    const range = spanCard!.getByRole('radio', { name: 'Date range' });
    expect(range).toHaveAttribute('aria-checked', 'true');
    await user.click(range);
    expect(spanCard!.getByLabelText('Default, from')).toHaveValue('2026-01-01');
    expect(spanCard!.getByLabelText('Default, to')).toHaveValue('2026-01-31');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('use the translated type names', async () => {
    const { last, Select } = spySelect();
    const { user } = await renderEditor({
      inputComponents: { ...hostInputs, select: Select },
      labels: { filterEditor: { typeNumber: 'Nombre', typeText: 'Texte' } },
    });
    await openFilters(user);
    expect(last('Type').field.choices).toEqual(['Texte', 'Nombre', 'Dropdown', 'Date range']);
  });

  it('keep the built-in dropdown while texts repeat or one is blank, and when type names collide', async () => {
    const twins: DashboardVariable = {
      name: 'twins',
      type: 'select',
      options: [
        { value: 'a', label: 'Same' },
        { value: 'b', label: 'Same' },
      ],
    };
    const blank: DashboardVariable = {
      name: 'blank',
      type: 'select',
      options: [{ value: 'a' }, { value: 'b', label: ' ' }],
    };
    const error = vi.spyOn(console, 'error');
    const { user } = await renderEditor({
      dashboard: { ...dashboard, variables: [twins, blank] },
      labels: { filterEditor: { typeText: 'Same', typeNumber: 'Same' } },
    });
    const dialog = within(await openFilters(user));
    for (const card of dialog.getAllByRole('group')) {
      const select = within(card).getByRole('combobox', { name: 'Default' });
      expect(select.tagName).toBe('SELECT');
      expect(within(select).getByRole('option', { name: 'No default' })).toBeInTheDocument();
      expect(within(card).getByRole('combobox', { name: 'Type' }).tagName).toBe('SELECT');
    }
    // Only the filter bar's message about its own dropdown: the dialog adds none.
    expect(error.mock.calls).toEqual([[expect.stringContaining('filter has two options')]]);
  });

  it('draw the default dates with the date component and save what it sends', async () => {
    const seen: InputProps<'text'>[] = [];
    const Spy = (props: InputProps<'text'>) => {
      seen.push(props);
      return <DateInput {...props} />;
    };
    const { user, onChange } = await renderEditor({
      inputComponents: { ...hostInputs, date: Spy },
    });
    const dialog = within(await openFilters(user));
    const spanCard = within(dialog.getAllByRole('group')[2]!);
    const from = spanCard.getByRole('textbox', { name: 'Default, from' });
    const to = spanCard.getByRole('textbox', { name: 'Default, to' });
    expect(from).toHaveAttribute('data-host', 'date');
    expect(to).toHaveAttribute('data-host', 'date');
    const fields = seen.map((props) => props.field);
    expect(fields).toContainEqual(
      expect.objectContaining({ key: 'from', kind: 'text', format: 'date', required: false }),
    );
    expect(fields.find((field) => field.key === 'from')!.description).toBeUndefined();
    expect(fields.find((field) => field.key === 'to')!.description).toMatch(/Without a default/);
    // Search's text Default is still the text component.
    expect(within(dialog.getAllByRole('group')[3]!).getByLabelText('Default')).toHaveAttribute(
      'data-host',
      'text',
    );

    await user.type(from, '2026-01-31');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    // One end alone is an error, shown under both ends.
    expect(from).toHaveAttribute('aria-invalid', 'true');
    expect(to).toHaveAttribute('aria-invalid', 'true');
    expect(from).toHaveFocus();
    await user.type(to, '2026-02-28');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        variables: expect.arrayContaining([
          { ...span, default: { from: '2026-01-31', to: '2026-02-28' } },
        ]),
      }),
    );
  });

  it("show the dialog's own control for a component that throws", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { user } = await renderEditor({
      inputComponents: { ...hostInputs, select: Broken, date: Broken },
    });
    const dialog = within(await openFilters(user));
    const [regionCard, topCard, spanCard] = dialog.getAllByRole('group').map((c) => within(c));
    const regionDefault = regionCard!.getByRole('combobox', { name: 'Default' });
    // FieldInput has no "No default" option; the dialog's own dropdown does.
    expect(within(regionDefault).getByRole('option', { name: 'No default' })).toBeInTheDocument();
    expect(topCard!.getByRole('combobox', { name: 'Type' }).tagName).toBe('SELECT');
    // FieldInput would draw a text box; the dialog's own control is a date input.
    expect(spanCard!.getByLabelText('Default, from')).toHaveAttribute('type', 'date');
    expect(spanCard!.getByLabelText('Default, to')).toHaveAttribute('type', 'date');
    expect(topCard!.getByLabelText('Default')).toHaveAttribute('data-host', 'number');
  });
});

describe('the dialogs when inputComponents is taken away', () => {
  it('show the built-in inputs, also in a dialog that is open, and the host ones again after', async () => {
    const error = vi.spyOn(console, 'error');
    const { user, rerender, onChange } = await renderEditor();
    const label = () =>
      within(screen.getByRole('dialog')).getAllByRole('textbox', { name: 'Label' })[0];
    await openFilters(user);
    expect(label()).toHaveAttribute('data-host', 'text');
    rerender({ inputComponents: undefined });
    expect(label()).not.toHaveAttribute('data-host');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    await openFilters(user);
    expect(label()).not.toHaveAttribute('data-host');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Dashboard settings' }));
    const settings = within(await screen.findByRole('dialog', { name: 'Dashboard settings' }));
    expect(settings.getByRole('textbox', { name: 'Title' })).not.toHaveAttribute('data-host');
    rerender({ inputComponents: hostInputs });
    const title = settings.getByRole('textbox', { name: 'Title' });
    expect(title).toHaveAttribute('data-host', 'text');
    await user.clear(title);
    await user.type(title, 'Revenue');
    await user.click(settings.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Revenue' }));
    expect(error).not.toHaveBeenCalled();
  });
});

describe('the dashboard settings dialog with inputComponents', () => {
  it('draws Title with the text component and keeps the Auto-refresh dropdown', async () => {
    const { user, onChange } = await renderEditor();
    await user.click(screen.getByRole('button', { name: 'Dashboard settings' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Dashboard settings' }));
    const title = dialog.getByRole('textbox', { name: 'Title' });
    expect(title).toHaveAttribute('data-host', 'text');
    expect(dialog.getByRole('combobox', { name: 'Auto-refresh' }).tagName).toBe('SELECT');
    await user.clear(title);
    await user.type(title, 'Revenue');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Revenue' }));
  });
});
