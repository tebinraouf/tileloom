import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import type { Dashboard as DashboardJson, DashboardVariable } from '@tileloom/core';
import { Dashboard, type DashboardProps } from '../Dashboard';
import type { InputProps } from '../input-components';
import { hostInputs, NumberInput, TextInput } from '../test/host-inputs';
import { defineWidgetType } from '../widget-type';

// The Edit filters and dashboard settings dialogs with the host's input components
// (decision 191). Their text and number boxes are the host's; tileloom's own pickers aren't.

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
  it("draws the text and number boxes with the host's components and keeps its own pickers", async () => {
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
    expect(regionCard!.getByRole('combobox', { name: 'Default' }).tagName).toBe('SELECT');

    // Not in use: the Type dropdown stays tileloom's, Name is editable.
    expect(topCard!.getByRole('combobox', { name: 'Type' }).tagName).toBe('SELECT');
    expect(topCard!.getByRole('textbox', { name: 'Name' })).not.toHaveAttribute('readonly');
    expect(topCard!.getByLabelText('Default')).toHaveAttribute('data-host', 'number');
    expect(topCard!.getByLabelText('Default')).toHaveValue('5');
    expect(spanCard!.getByLabelText('Default, from')).not.toHaveAttribute('data-host');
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
