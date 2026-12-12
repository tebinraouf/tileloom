import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as z from 'zod';
import { defineDataSource, type Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard, type DashboardProps } from '../Dashboard';
import type { InputProps } from '../input-components';
import { hostInputs, NumberInput, TextInput } from '../test/host-inputs';
import { defineWidgetType } from '../widget-type';
// Already loaded, as on a fast connection: a field that shows before the host-input chunk has
// arrived keeps the built-in input (see AddWidgetDialog.slow-inputs.test.tsx).
import './HostField';

afterEach(() => vi.restoreAllMocks());

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: z.object({
    storeId: z.string().meta({ title: 'Store' }),
    since: z.iso.date().optional().meta({ title: 'Since' }),
    region: z.enum(['eu', 'us']).default('eu'),
  }),
  query: async () => ({ value: 1 }),
});

const kpi = defineWidgetType({
  type: 'kpi',
  name: 'KPI',
  inputs: { primary: { shapes: ['scalar'] } },
  optionsSchema: z.object({
    prefix: z.string().default('$'),
    decimals: z.int().min(0).max(4).optional(),
    compact: z.boolean().default(false),
  }),
  defaultSize: { w: 3, h: 2 },
  component: () => <p>kpi</p>,
});

const empty: DashboardJson = { version: 2, title: 'Sales', layout: { lg: [] }, widgets: [] };

function renderEditor(props: Partial<DashboardProps>) {
  const onChange = vi.fn();
  render(
    <Dashboard
      dashboard={empty}
      widgetTypes={[kpi]}
      dataSources={[revenue]}
      defaultMode="edit"
      onChange={onChange}
      {...props}
    />,
  );
  return { onChange, user: userEvent.setup() };
}

const host = (element: HTMLElement) => element.getAttribute('data-host');

describe('the add-widget wizard with host input components', () => {
  it('draws params, settings and the title with them, and saves typed values', async () => {
    const seen: InputProps[] = [];
    const DateInput = (props: InputProps<'text'>) => {
      seen.push(props);
      return <TextInput {...props} />;
    };
    const { onChange, user } = renderEditor({
      inputComponents: { ...hostInputs, date: DateInput },
    });
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
    await user.click(within(dialog).getByRole('radio', { name: 'KPI' }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    // The wizard's own pickers stay built-in.
    expect(host(within(dialog).getByRole('combobox', { name: 'Data for primary' }))).toBeNull();
    const store = await within(dialog).findByRole('textbox', { name: 'Store' });
    expect(host(store)).toBe('text');
    expect(within(dialog).getByRole('radio', { name: 'eu' })).toBeChecked();
    // Next checks the fields, and the message sits under the host control.
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(store).toHaveAccessibleDescription('Required');
    expect(store).toBeInvalid();
    await user.type(store, 'a');
    await user.type(within(dialog).getByRole('textbox', { name: 'Since' }), '2026-01-01');
    await user.click(within(dialog).getByRole('radio', { name: 'us' }));
    // Never disabled or read-only in the wizard.
    expect(seen.at(-1)).toMatchObject({
      disabled: false,
      readOnly: false,
      field: { format: 'date' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    const title = await within(dialog).findByRole('textbox', { name: 'Title' });
    expect(host(title)).toBe('text');
    await user.type(title, 'Store A');
    expect(host(within(dialog).getByRole('textbox', { name: 'prefix' }))).toBe('text');
    const decimals = within(dialog).getByRole('textbox', { name: 'decimals' });
    expect(host(decimals)).toBe('number');
    await user.type(decimals, '9');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(decimals).toHaveAccessibleDescription('Must be at most 4');
    await user.clear(decimals);
    await user.type(decimals, '2');
    await user.click(within(dialog).getByRole('switch', { name: 'compact' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onChange.mock.lastCall![0].widgets).toEqual([
      {
        id: 'kpi-1',
        type: 'kpi',
        title: 'Store A',
        queries: [
          {
            slot: 'primary',
            dataSourceId: 'revenue',
            params: { storeId: 'a', since: '2026-01-01', region: 'us' },
          },
        ],
        options: { prefix: '$', decimals: 2, compact: true },
      },
    ]);
  });

  it('finds a component by own key only, so a format named toString finds none', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { user } = renderEditor({
      inputComponents: { number: NumberInput },
      dataSources: [
        defineDataSource({
          id: 'odd',
          name: 'Odd',
          returns: 'scalar',
          paramsSchema: z.object({
            count: z.number().meta({ title: 'Count' }),
            name: z.string().meta({ title: 'Name', format: 'toString' }),
            kind: z.string().meta({ title: 'Kind', format: 'constructor' }),
          }),
          query: async () => ({ value: 1 }),
        }),
      ],
    });
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
    await user.click(within(dialog).getByRole('radio', { name: 'KPI' }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    // Host components are in use on this step.
    expect(host(await within(dialog).findByRole('textbox', { name: 'Count' }))).toBe('number');
    for (const name of ['Name', 'Kind']) {
      const input = within(dialog).getByRole('textbox', { name });
      expect(host(input)).toBeNull();
      await user.type(input, 'a');
      expect(input).toHaveValue('a');
    }
    expect(error).not.toHaveBeenCalled();
  });

  it("checks what a component sent against the schema, like the built-in input's value", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Sends a number the schema refuses, and a DOM event where a string belongs.
    const Loose = ({ onChange, controlProps }: InputProps<'number'>) => (
      <button {...controlProps} type="button" onClick={() => onChange(2.5)} />
    );
    const Careless = ({ value, onChange, controlProps }: InputProps<'text'>) => (
      <input {...controlProps} value={value} onChange={onChange as never} />
    );
    const { onChange, user } = renderEditor({
      inputComponents: { number: Loose, text: Careless },
      dataSources: [
        defineDataSource({
          id: 'plain',
          name: 'Plain',
          returns: 'scalar',
          query: async () => ({ value: 1 }),
        }),
      ],
    });
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
    await user.click(within(dialog).getByRole('radio', { name: 'KPI' }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.type(await within(dialog).findByRole('textbox', { name: 'prefix' }), 'EUR');
    await user.click(within(dialog).getByRole('button', { name: 'decimals' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(within(dialog).getByRole('button', { name: 'decimals' })).toHaveAccessibleDescription(
      'Enter a whole number',
    );
    expect(onChange).not.toHaveBeenCalled();
    // The event never became the prefix.
    expect(within(dialog).getByRole('textbox', { name: 'prefix' })).toHaveValue('$');
  });
});
