import { type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as z from 'zod';
import { bind, type Dashboard as DashboardJson } from '@tileloom/core';
import { ActionError, defineAction, type AnyAction } from '@tileloom/core/actions';
import { Dashboard, type DashboardProps } from '../Dashboard';
import { formWidget } from '../form-widget';
import type { InputComponents, InputProps } from '../input-components';
import { hostInputs, Switch, TextInput } from '../test/host-inputs';

afterEach(() => vi.restoreAllMocks());

const inputSchema = z.object({
  storeId: z.string().meta({ title: 'Store', description: 'Where the order goes.' }),
  product: z.string().min(1).meta({ title: 'Product' }),
  quantity: z.number().int().min(1).default(1).meta({ title: 'Quantity' }),
  due: z.iso.date().meta({ title: 'Due' }),
  email: z.email().optional().meta({ title: 'Email' }),
  size: z.enum(['s', 'm']).meta({ title: 'Size' }),
  gift: z.boolean().default(false).meta({ title: 'Gift' }),
});

type Run = (input: Record<string, unknown>) => Promise<unknown>;

const order = (run: Run, extra: Partial<AnyAction> = {}): AnyAction =>
  defineAction({ id: 'create-order', name: 'Create order', inputSchema, run, ...extra });

const dashboard: DashboardJson = {
  version: 2,
  title: 'Orders',
  layout: { lg: [{ i: 'form-1', x: 0, y: 0, w: 4, h: 8 }] },
  widgets: [
    {
      id: 'form-1',
      type: 'form',
      title: 'New order',
      queries: [],
      options: { action: 'create-order', inputs: { storeId: bind('storeId') } } as never,
    },
  ],
};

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

function setup(
  action: AnyAction,
  inputComponents: InputComponents | undefined,
  props: Partial<DashboardProps> = {},
) {
  const base: DashboardProps = {
    dashboard,
    widgetTypes: [formWidget],
    dataSources: [],
    actions: [action],
    context: { storeId: 's1' },
    inputComponents,
    ...props,
  };
  const view = render(<Dashboard {...base} />);
  const rerender = (next: Partial<DashboardProps>) =>
    view.rerender(<Dashboard {...base} {...next} />);
  const live = () => view.container.querySelector('[aria-live="polite"]')!;
  return { ...view, rerender, live, user: userEvent.setup() };
}

const form = () => screen.findByRole('group', { name: 'Create order' });
const host = (element: HTMLElement) => element.getAttribute('data-host');

describe('the form tile with host input components', () => {
  it('picks a component by format first, then by field type, else the built-in input', async () => {
    setup(
      order(async () => null),
      { text: TextInput, date: DateInput, boolean: Switch },
    );
    const group = await form();
    expect(host(within(group).getByRole('textbox', { name: 'Due' }))).toBe('date');
    // No `email` key, so the field's type decides.
    expect(host(within(group).getByRole('textbox', { name: 'Email (optional)' }))).toBe('text');
    expect(host(within(group).getByRole('textbox', { name: 'Product' }))).toBe('text');
    expect(host(within(group).getByRole('switch', { name: 'Gift' }))).toBe('boolean');
    // No component for these two types.
    expect(host(within(group).getByRole('spinbutton', { name: 'Quantity (optional)' }))).toBeNull();
    expect(host(within(group).getByRole('combobox', { name: 'Size' }))).toBeNull();
    // tileloom's label and help text, around the host's control.
    expect(within(group).getByRole('textbox', { name: 'Store' })).toHaveAccessibleDescription(
      'Where the order goes. Filled in by this page.',
    );
  });

  it("reads only the map's own keys, and skips a value that is not a component", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const schema = z.object({
      // Formats that name something every object inherits.
      a: z.string().meta({ title: 'A', format: 'constructor' }),
      b: z.string().meta({ title: 'B', format: 'toString' }),
      c: z.string().meta({ title: 'C', format: '__proto__' }),
      d: z.iso.date().meta({ title: 'D' }),
      e: z.boolean().meta({ title: 'E' }),
    });
    const action = defineAction({
      id: 'create-order',
      name: 'Create order',
      inputSchema: schema,
      run: async () => null,
    });
    const inherited = Object.create({ text: TextInput, boolean: Switch }) as Record<
      string,
      unknown
    >;
    inherited.date = 'DateInput';
    inherited.number = 7;
    setup(action, inherited as InputComponents, {
      dashboard: {
        ...dashboard,
        widgets: [{ ...dashboard.widgets[0]!, options: { action: 'create-order' } }],
      },
    });
    const group = await form();
    for (const name of ['A', 'B', 'C']) {
      expect(host(within(group).getByRole('textbox', { name }))).toBeNull();
    }
    // The built-in date input, which has no textbox role.
    expect(within(group).getByLabelText('D')).toHaveAttribute('type', 'date');
    expect(within(group).getByRole('checkbox', { name: 'E' })).toBeInTheDocument();
  });

  it('falls back from a format that is not a component to the field type', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setup(
      order(async () => null),
      { text: TextInput, date: null } as unknown as InputComponents,
    );
    const group = await form();
    expect(host(within(group).getByRole('textbox', { name: 'Due' }))).toBe('text');
  });

  it('sends typed values to the action and resets the host inputs', async () => {
    const run = vi.fn<Run>(async () => null);
    const { user } = setup(order(run), { ...hostInputs, date: DateInput });
    const group = await form();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    const quantity = within(group).getByRole('textbox', { name: 'Quantity (optional)' });
    expect(quantity).toHaveValue('1');
    await user.clear(quantity);
    await user.type(quantity, '3');
    await user.type(within(group).getByRole('textbox', { name: 'Due' }), '2027-01-31');
    await user.click(within(group).getByRole('radio', { name: 'm' }));
    await user.click(within(group).getByRole('switch', { name: 'Gift' }));
    await user.click(within(group).getByRole('button', { name: 'Create order' }));

    expect(await within(group).findByText('Done')).toBeInTheDocument();
    expect(run.mock.calls[0]![0]).toEqual({
      storeId: 's1',
      product: 'Tea',
      quantity: 3,
      due: '2027-01-31',
      size: 'm',
      gift: true,
    });
    expect(within(group).getByRole('textbox', { name: 'Product' })).toHaveValue('');
    expect(within(group).getByRole('textbox', { name: 'Quantity (optional)' })).toHaveValue('1');
    expect(within(group).getByRole('switch', { name: 'Gift' })).not.toBeChecked();
    expect(within(group).queryByRole('radio', { checked: true })).toBeNull();
  });

  it('validates on blur and on submit, and focuses the first invalid host control', async () => {
    const run = vi.fn<Run>(async () => null);
    const { user, live } = setup(order(run), { ...hostInputs, date: DateInput });
    const group = await form();
    const product = within(group).getByRole('textbox', { name: 'Product' });
    await user.click(product);
    await user.tab();
    expect(product).toBeInvalid();
    expect(product).toHaveAccessibleDescription('Required');

    await user.type(product, 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    // Product is fine now; Due is the first of the two that aren't.
    expect(live()).toHaveTextContent('Fix 2 fields to continue.');
    expect(within(group).getByRole('textbox', { name: 'Due' })).toHaveFocus();
    expect(within(group).getByRole('radiogroup', { name: 'Size' })).toBeInvalid();
    expect(run).not.toHaveBeenCalled();
    expect(group.querySelector('[role="alert"]')).toBeNull();
  });

  it('focuses the first focusable part when the id is elsewhere or was not forwarded', async () => {
    // Forwards nothing: no id, no name.
    const Bare = ({ value, onChange }: InputProps<'text'>) => (
      <input data-host="bare" value={value} onChange={(event) => onChange(event.target.value)} />
    );
    const run = vi.fn<Run>(async () => null);
    const { user, rerender } = setup(order(run), { date: Bare, select: hostInputs.select });
    const group = await form();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    expect(group.querySelector('[data-host="bare"]')).toHaveFocus();

    // The radio group has the id but can't take focus; its first radio can.
    fireEvent.change(group.querySelector('[data-host="bare"]')!, {
      target: { value: '2027-01-31' },
    });
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    expect(within(group).getByRole('radio', { name: 's' })).toHaveFocus();

    // Mixed: a built-in input that comes first in the form wins over a host one after it.
    rerender({ inputComponents: { select: hostInputs.select } });
    const mixed = await form();
    await user.clear(within(mixed).getByRole('textbox', { name: 'Product' }));
    await user.click(within(mixed).getByRole('button', { name: 'Create order' }));
    expect(within(mixed).getByRole('textbox', { name: 'Product' })).toHaveFocus();
    expect(host(within(mixed).getByRole('textbox', { name: 'Product' }))).toBeNull();
    // And a host one that comes first wins over a built-in one after it.
    rerender({ inputComponents: { text: TextInput } });
    const other = await form();
    await user.click(within(other).getByRole('button', { name: 'Create order' }));
    expect(within(other).getByRole('textbox', { name: 'Product' })).toHaveFocus();
    expect(host(within(other).getByRole('textbox', { name: 'Product' }))).toBe('text');
    expect(within(other).getByRole('combobox', { name: 'Size' })).toBeInvalid();
    expect(run).not.toHaveBeenCalled();
  });

  it("shows the action's own messages under the host controls", async () => {
    const run = vi.fn<Run>(async () => {
      throw new ActionError('The order was not placed.', { due: 'Too soon.', storeId: 'Closed.' });
    });
    const { user, live } = setup(order(run), { ...hostInputs, date: DateInput });
    const group = await form();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.type(within(group).getByRole('textbox', { name: 'Due' }), '2027-01-31');
    await user.click(within(group).getByRole('radio', { name: 's' }));
    await user.click(within(group).getByRole('button', { name: 'Create order' }));

    const due = within(group).getByRole('textbox', { name: 'Due' });
    await waitFor(() => expect(due).toHaveAccessibleDescription('Too soon.'));
    const store = within(group).getByRole('textbox', { name: 'Store' });
    expect(store).toHaveAccessibleDescription(
      'Where the order goes. Filled in by this page. Closed.',
    );
    // The bound field comes first in the form.
    expect(store).toHaveFocus();
    expect(live()).toHaveTextContent('The order was not placed. Fix 2 fields to continue.');
  });

  it('shows a bound value read-only in the text component, whatever its format', async () => {
    const seen: InputProps[] = [];
    const Spy = (props: InputProps<'text'>) => {
      seen.push(props);
      return <TextInput {...props} />;
    };
    const run = vi.fn<Run>(async () => null);
    const bound: DashboardJson = {
      ...dashboard,
      widgets: [
        {
          ...dashboard.widgets[0]!,
          options: {
            action: 'create-order',
            inputs: { storeId: bind('storeId'), due: bind('due') },
          } as never,
        },
      ],
    };
    const { user, rerender } = setup(
      order(run),
      { text: Spy, date: DateInput },
      {
        dashboard: bound,
        context: { storeId: 's1', due: '2027-01-31' },
      },
    );
    const group = await form();
    const due = within(group).getByRole('textbox', { name: 'Due' });
    expect(host(due)).toBe('text');
    expect(due).toHaveValue('2027-01-31');
    expect(due).toHaveAttribute('readonly');
    expect(seen.find((props) => props.field.key === 'due')).toMatchObject({
      readOnly: true,
      disabled: false,
      field: { kind: 'text', required: false },
    });
    // Whatever the component does, a bound value is what runs.
    fireEvent.change(due, { target: { value: '1999-01-01' } });
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.selectOptions(within(group).getByRole('combobox', { name: 'Size' }), 's');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    expect(run.mock.calls[0]![0]).toMatchObject({ storeId: 's1', due: '2027-01-31' });

    // Without a text component, the bound value is the built-in read-only input.
    rerender({ inputComponents: { date: DateInput } });
    const plain = within(await form()).getByRole('textbox', { name: 'Due' });
    expect(host(plain)).toBeNull();
    expect(plain).toHaveAttribute('readonly');
  });

  it('tells a component the type of the field, not the format, and text for a bound value', async () => {
    const seen = new Map<string, InputProps>();
    const Spy = (props: InputProps) => {
      seen.set(props.field.key, props);
      return <input {...props.controlProps} />;
    };
    const rated = defineAction({
      id: 'create-order',
      name: 'Create order',
      inputSchema: z.object({
        storeId: z.number().meta({ title: 'Store' }),
        due: z.iso.date().meta({ title: 'Due' }),
        stars: z.number().meta({ title: 'Stars', format: 'rating' }),
      }),
      run: async () => null,
    });
    setup(rated, { text: Spy, date: Spy, rating: Spy }, { context: { storeId: 7 } });
    await form();
    expect(seen.get('due')).toMatchObject({ kind: 'text', field: { format: 'date' } });
    expect(seen.get('stars')).toMatchObject({ kind: 'number', field: { format: 'rating' } });
    // A bound number parameter is shown as text.
    expect(seen.get('storeId')).toMatchObject({ kind: 'text', readOnly: true });
  });

  it('is read-only while a question is open or the action runs, and drops changes', async () => {
    const seen = new Map<string, InputProps>();
    const Spy = (props: InputProps<'text'>) => {
      seen.set(props.field.key, props);
      return <TextInput {...props} />;
    };
    let finish: () => void = () => {};
    const run = vi.fn<Run>(() => new Promise((resolve) => (finish = () => resolve(null))));
    const { user } = setup(order(run, { confirm: true }), { ...hostInputs, text: Spy });
    const group = await form();
    const product = within(group).getByRole('textbox', { name: 'Product' });
    await user.type(product, 'Tea');
    await user.type(within(group).getByRole('textbox', { name: 'Due' }), '2027-01-31');
    await user.click(within(group).getByRole('radio', { name: 's' }));
    expect(seen.get('product')).toMatchObject({ readOnly: false, disabled: false });

    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await within(group).findByRole('button', { name: 'Confirm' });
    expect(seen.get('product')).toMatchObject({ readOnly: true, disabled: false });
    expect(product).toHaveAttribute('readonly');
    // A component that ignores readOnly changes nothing.
    await user.click(within(group).getByRole('switch', { name: 'Gift' }));
    expect(within(group).getByRole('switch', { name: 'Gift' })).not.toBeChecked();

    await user.click(within(group).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(group).toHaveAttribute('aria-busy', 'true'));
    expect(seen.get('product')).toMatchObject({ readOnly: true, disabled: false });
    fireEvent.change(product, { target: { value: 'Coffee' } });
    expect(product).toHaveValue('Tea');

    await act(async () => finish());
    expect(await within(group).findByText('Done')).toBeInTheDocument();
    expect(seen.get('product')).toMatchObject({ readOnly: false });
    expect(run.mock.calls[0]![0]).toMatchObject({ product: 'Tea', gift: false });
  });

  it('is disabled in edit mode', async () => {
    const seen = new Map<string, InputProps>();
    const Spy = (props: InputProps<'text'>) => {
      seen.set(props.field.key, props);
      return <TextInput {...props} />;
    };
    const run = vi.fn<Run>(async () => null);
    const { rerender } = setup(order(run), { ...hostInputs, text: Spy }, { mode: 'view' });
    await form();
    expect(seen.get('product')).toMatchObject({ disabled: false });

    rerender({ mode: 'edit' });
    // The tile stays mounted at the first Edit (decision 197). This only waits for the grid's
    // code to arrive, so that it doesn't land after the test.
    await screen.findByRole('button', { name: /^Move / });
    const editing = await form();
    expect(seen.get('product')).toMatchObject({ disabled: true, readOnly: false });
    // The bound field too.
    expect(seen.get('storeId')).toMatchObject({ disabled: true, readOnly: true });
    expect(within(editing).getByRole('textbox', { name: 'Product' })).toBeDisabled();
    expect(within(editing).getByRole('switch', { name: 'Gift' })).toBeDisabled();
    expect(editing).toHaveTextContent("Forms don't run while you're editing.");
    fireEvent.keyDown(within(editing).getByRole('textbox', { name: 'Product' }), { key: 'Enter' });
    expect(run).not.toHaveBeenCalled();
  });

  it('keeps the form working, with the value, when one component throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = (): ReactElement => {
      throw new Error('no provider');
    };
    const run = vi.fn<Run>(async () => null);
    const { user } = setup(order(run), { ...hostInputs, date: Broken });
    const group = await form();
    const due = within(group).getByLabelText('Due');
    expect(host(due)).toBeNull();
    expect(due).toHaveAttribute('type', 'date');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    // Host and built-in fields are checked and focused in one order.
    expect(within(group).getByRole('textbox', { name: 'Product' })).toHaveFocus();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.type(due, '2027-01-31');
    await user.click(within(group).getByRole('radio', { name: 'm' }));
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    expect(await within(group).findByText('Done')).toBeInTheDocument();
    expect(run.mock.calls[0]![0]).toMatchObject({ due: '2027-01-31', product: 'Tea' });
    expect(
      error.mock.calls.some(([first]) => String(first).includes('threw while rendering')),
    ).toBe(true);
  });
});

describe('Enter in a form tile with host input components', () => {
  function Combo({ value, onChange, controlProps }: InputProps<'text'>) {
    return (
      <>
        <input
          {...controlProps}
          role="combobox"
          aria-expanded={value === 'open'}
          aria-controls="popup"
          data-host="combo"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            // Enter picks the highlighted option while the value says so.
            if (event.key === 'Enter' && value === 'pick') event.preventDefault();
          }}
        />
        {createPortal(<input aria-label="Search options" data-host="portal" />, document.body)}
      </>
    );
  }

  it("doesn't submit when the control used the key, is expanded, or sits in a portal", async () => {
    const run = vi.fn<Run>(async () => null);
    const schema = z.object({ city: z.string().meta({ title: 'City', format: 'city' }) });
    const action = defineAction({
      id: 'create-order',
      name: 'Create order',
      inputSchema: schema,
      run,
    });
    const { user } = setup(
      action,
      { city: Combo },
      {
        dashboard: {
          ...dashboard,
          widgets: [{ ...dashboard.widgets[0]!, options: { action: 'create-order' } }],
        },
      },
    );
    const group = await form();
    const city = within(group).getByRole('combobox', { name: 'City' });

    await user.type(city, 'pick{Enter}');
    expect(run).not.toHaveBeenCalled();
    await user.clear(city);
    await user.type(city, 'open{Enter}');
    expect(run).not.toHaveBeenCalled();
    // React hands the tile key presses from a portal, though the input is outside it.
    await user.type(screen.getByRole('textbox', { name: 'Search options' }), 'x{Enter}');
    expect(run).not.toHaveBeenCalled();

    await user.clear(city);
    await user.type(city, 'Oslo{Enter}');
    expect(await within(group).findByText('Done')).toBeInTheDocument();
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]![0]).toEqual({ city: 'Oslo' });
  });
});
