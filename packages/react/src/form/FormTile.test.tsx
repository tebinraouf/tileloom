import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import fc from 'fast-check';
import * as z from 'zod';
import {
  bind,
  bindVariable,
  defineDataSource,
  type Dashboard as DashboardJson,
  type DashboardVariable,
  type JsonValue,
} from '@tileloom/core';
import { ActionError, defineAction, type AnyAction } from '@tileloom/core/actions';
import { Dashboard, type DashboardProps } from '../Dashboard';
import { formWidget, type FormOptions } from '../form-widget';
import { defineWidgetType, type WidgetProps } from '../widget-type';

afterEach(() => vi.restoreAllMocks());

function Echo({ data }: WidgetProps) {
  const result = data.primary?.[0];
  return <p>{result?.shape === 'scalar' ? `count ${String(result.data.value)}` : 'none'}</p>;
}

const echo = defineWidgetType({
  type: 'echo',
  name: 'Echo',
  inputs: { primary: { shapes: ['scalar'] } },
  component: Echo,
});

const inputSchema = z.object({
  storeId: z.string().meta({ title: 'Store', description: 'Where the order goes.' }),
  product: z.string().min(1).meta({ title: 'Product' }),
  quantity: z.number().int().min(1).default(1).meta({ title: 'Quantity' }),
  note: z.string().optional().meta({ title: 'Note' }),
  gift: z.boolean().default(false).meta({ title: 'Gift' }),
  items: z.array(z.string()).optional(),
});

type Run = (input: Record<string, unknown>, context: { signal: AbortSignal }) => Promise<unknown>;

function orderAction(run: Run, extra: Partial<AnyAction> = {}): AnyAction {
  return defineAction({
    id: 'create-order',
    name: 'Create order',
    description: 'Adds an order to the current store.',
    inputSchema,
    invalidates: ['orders'],
    run,
    ...extra,
  });
}

const variables: DashboardVariable[] = [
  { name: 'region', type: 'select', label: 'Region', options: [{ value: 'eu' }, { value: 'us' }] },
];

function dashboardWith(
  options: FormOptions | Record<string, JsonValue>,
  extra: Partial<DashboardJson> = {},
): DashboardJson {
  return {
    version: 2,
    title: 'Orders',
    layout: {
      lg: [
        { i: 'form-1', x: 0, y: 0, w: 4, h: 6 },
        { i: 'count', x: 4, y: 0, w: 4, h: 2 },
      ],
    },
    widgets: [
      { id: 'form-1', type: 'form', title: 'New order', queries: [], options: options as never },
      {
        id: 'count',
        type: 'echo',
        title: 'Orders so far',
        queries: [{ slot: 'primary', dataSourceId: 'orders' }],
      },
    ],
    ...extra,
  };
}

const bound = { action: 'create-order', inputs: { storeId: bind('storeId') } };

function setup(
  action: AnyAction | null,
  options: FormOptions | Record<string, JsonValue> = bound,
  props: Partial<DashboardProps> = {},
) {
  let count = 0;
  const query = vi.fn(async () => ({ value: ++count }));
  const orders = defineDataSource({ id: 'orders', name: 'Orders', returns: 'scalar', query });
  const base: DashboardProps = {
    dashboard: dashboardWith(options),
    widgetTypes: [echo, formWidget],
    dataSources: [orders],
    actions: action ? [action] : undefined,
    context: { storeId: 's1' },
    queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    ...props,
  };
  const view = render(<Dashboard {...base} />);
  const rerender = (next: Partial<DashboardProps>) =>
    view.rerender(<Dashboard {...base} {...next} />);
  const live = () => view.container.querySelector('[aria-live="polite"]')!;
  return { ...view, rerender, live, query, user: userEvent.setup() };
}

const form = (name = 'Create order') => screen.findByRole('group', { name });

describe('the form tile', () => {
  it('shows a form generated from the action, with a bound input locked', async () => {
    setup(orderAction(async () => null));
    const group = await form();
    expect(group).toHaveTextContent('Adds an order to the current store.');
    const tile = group.closest('article')!;
    expect(within(tile).getByRole('heading', { name: 'New order' })).toBeInTheDocument();
    // Nothing to refetch, so no refresh button.
    expect(within(tile).queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();

    const store = within(group).getByRole('textbox', { name: 'Store' });
    expect(store).toHaveValue('s1');
    expect(store).toHaveAttribute('readonly');
    expect(store).toHaveAccessibleDescription('Where the order goes. Filled in by this page.');
    expect(within(group).getByRole('textbox', { name: 'Product' })).toBeRequired();
    expect(within(group).getByRole('spinbutton', { name: 'Quantity (optional)' })).toHaveValue(1);
    expect(within(group).getByRole('textbox', { name: 'Note (optional)' })).toHaveValue('');
    expect(within(group).getByRole('checkbox', { name: 'Gift' })).not.toBeChecked();
    // No control for the array input, and no <form> or named inputs for a host form to pick up.
    expect(within(group).queryByText('items')).not.toBeInTheDocument();
    expect(group.querySelector('form, [name]')).toBeNull();
    expect(within(group).getByRole('button', { name: 'Create order' })).toHaveAttribute(
      'type',
      'button',
    );
  });

  it('draws email, url and date fields as native inputs, and a bound date as read-only text', async () => {
    const dated = defineAction({
      id: 'create-order',
      name: 'Create order',
      inputSchema: z.object({
        email: z.email().meta({ title: 'Email' }),
        site: z.url().optional().meta({ title: 'Site' }),
        due: z.iso.date().meta({ title: 'Due' }),
        shipped: z.iso.date().meta({ title: 'Shipped' }),
      }),
      run: async () => null,
    });
    const { container } = setup(
      dated,
      { action: 'create-order', inputs: { shipped: bind('shipped') } },
      { context: { shipped: '2027-01-31' } },
    );
    const group = await form();
    const email = within(group).getByRole('textbox', { name: 'Email' });
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('dir', 'ltr');
    expect(within(group).getByRole('textbox', { name: 'Site (optional)' })).toHaveAttribute(
      'type',
      'url',
    );
    expect(within(group).getByLabelText('Due')).toHaveAttribute('type', 'date');
    const shipped = within(group).getByRole('textbox', { name: 'Shipped' });
    expect(shipped).toHaveAttribute('type', 'text');
    expect(shipped).toHaveAttribute('readonly');
    expect(shipped).toHaveValue('2027-01-31');
    // No native checks: nothing is marked required, and no <form> could show a bubble.
    expect(container.querySelector('[required], form')).toBeNull();
  });

  it('runs the action on click, resets, says so and refetches what it invalidates', async () => {
    const run = vi.fn<Run>(async () => ({ secret: 'never shown' }));
    const { user, live, query } = setup(orderAction(run));
    const group = await form();
    expect(await screen.findByText('count 1')).toBeInTheDocument();

    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.clear(within(group).getByRole('spinbutton', { name: 'Quantity (optional)' }));
    await user.type(within(group).getByRole('spinbutton', { name: 'Quantity (optional)' }), '3');
    await user.click(within(group).getByRole('checkbox', { name: 'Gift' }));
    await user.click(within(group).getByRole('button', { name: 'Create order' }));

    expect(await within(group).findByText('Done')).toBeInTheDocument();
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]![0]).toEqual({
      storeId: 's1',
      product: 'Tea',
      quantity: 3,
      gift: true,
    });
    expect(live()).toHaveTextContent('Create order: done');
    expect(within(group).getByRole('textbox', { name: 'Product' })).toHaveValue('');
    expect(within(group).getByRole('spinbutton', { name: 'Quantity (optional)' })).toHaveValue(1);
    expect(within(group).getByRole('checkbox', { name: 'Gift' })).not.toBeChecked();
    expect(group).not.toHaveTextContent('never shown');
    expect(await screen.findByText('count 2')).toBeInTheDocument();
    expect(query).toHaveBeenCalledTimes(2);

    // "Done" goes away as soon as the viewer starts the next record.
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'C');
    expect(within(group).queryByText('Done')).not.toBeInTheDocument();
  });

  it('submits on Enter in an input without submitting a form around the dashboard', async () => {
    const run = vi.fn<Run>(async () => null);
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const user = userEvent.setup();
    render(
      <form onSubmit={onSubmit}>
        <Dashboard
          dashboard={dashboardWith(bound)}
          widgetTypes={[echo, formWidget]}
          dataSources={[
            defineDataSource({
              id: 'orders',
              name: 'Orders',
              returns: 'scalar',
              query: async () => ({ value: 1 }),
            }),
          ]}
          actions={[orderAction(run)]}
          context={{ storeId: 's1' }}
        />
      </form>,
    );
    const group = await form();
    const product = within(group).getByRole('textbox', { name: 'Product' });
    await user.type(product, 'Tea');

    // Enter that ends an IME composition isn't a submit.
    fireEvent.keyDown(product, { key: 'Enter', isComposing: true });
    expect(run).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');
    expect(await within(group).findByText('Done')).toBeInTheDocument();
    expect(run).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    // Focus stays in the field, now empty, ready for the next record.
    expect(product).toHaveFocus();
    expect(product).toHaveValue('');
  });

  it('checks the fields first, focuses the first bad one and says how many', async () => {
    const run = vi.fn<Run>(async () => null);
    const { user, live } = setup(orderAction(run));
    const group = await form();
    const quantity = within(group).getByRole('spinbutton', { name: 'Quantity (optional)' });
    await user.clear(quantity);
    await user.type(quantity, '0');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));

    const product = within(group).getByRole('textbox', { name: 'Product' });
    expect(product).toBeInvalid();
    expect(product).toHaveAccessibleDescription('Required');
    expect(quantity).toHaveAccessibleDescription('Must be at least 1');
    expect(product).toHaveFocus();
    expect(live()).toHaveTextContent('Fix 2 fields to continue.');
    expect(run).not.toHaveBeenCalled();
    expect(group.querySelector('[role="alert"]')).toBeNull();

    // A field is also checked when focus leaves it.
    await user.clear(quantity);
    await user.type(quantity, '2');
    await user.tab();
    expect(quantity).toBeValid();
  });

  it('clears a field message while typing once the value is fixed', async () => {
    const run = vi.fn<Run>(async () => null);
    const { user, live } = setup(orderAction(run));
    const group = await form();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    const quantity = within(group).getByRole('spinbutton', { name: 'Quantity (optional)' });
    await user.clear(quantity);
    await user.type(quantity, '0{Enter}');
    expect(quantity).toHaveAccessibleDescription('Must be at least 1');
    expect(live()).toHaveTextContent('Fix 1 field to continue.');
    expect(quantity).toHaveFocus();

    // Still wrong: the message follows the value, with no blur.
    fireEvent.change(quantity, { target: { value: '1.5' } });
    expect(quantity).toHaveAccessibleDescription('Enter a whole number');
    await user.type(quantity, '{Backspace}{Backspace}{Backspace}2');
    expect(quantity).toBeValid();
    expect(quantity).not.toHaveAccessibleDescription();
    expect(quantity).toHaveFocus();

    // Once cleared, nothing new shows until focus leaves.
    await user.clear(quantity);
    await user.type(quantity, '0');
    expect(quantity).not.toHaveAccessibleDescription();
    expect(quantity).not.toHaveAttribute('aria-invalid');
    await user.tab();
    expect(quantity).toHaveAccessibleDescription('Must be at least 1');
    expect(run).not.toHaveBeenCalled();
  });

  it('asks first when the action says so, and Cancel or Escape runs nothing', async () => {
    const run = vi.fn<Run>(async () => null);
    const { user } = setup(orderAction(run, { confirm: 'Place this order?' }));
    const group = await form();
    const product = within(group).getByRole('textbox', { name: 'Product' });
    await user.type(product, 'Tea{Enter}');

    const panel = await within(group).findByRole('group', { name: 'Place this order?' });
    expect(panel).toHaveFocus();
    expect(within(group).queryByRole('button', { name: 'Create order' })).not.toBeInTheDocument();
    const buttons = within(panel).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(['Cancel', 'Confirm']);
    // Enter on the panel itself confirms nothing, and fields don't change meanwhile.
    await user.keyboard('{Enter}');
    fireEvent.change(product, { target: { value: 'Coffee' } });
    expect(product).toHaveValue('Tea');
    expect(run).not.toHaveBeenCalled();

    await user.keyboard('{Escape}');
    expect(within(group).queryByRole('group')).not.toBeInTheDocument();
    expect(product).toHaveFocus();
    expect(run).not.toHaveBeenCalled();

    // Opened from the button, which the panel replaces, Cancel puts focus on the new button.
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await user.click(await within(group).findByRole('button', { name: 'Cancel' }));
    expect(within(group).getByRole('button', { name: 'Create order' })).toHaveFocus();
    expect(run).not.toHaveBeenCalled();

    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await user.click(await within(group).findByRole('button', { name: 'Confirm' }));
    expect(await within(group).findByText('Done')).toBeInTheDocument();
    expect(run).toHaveBeenCalledTimes(1);
    expect(within(group).getByRole('button', { name: 'Create order' })).toHaveFocus();
  });

  it('asks a default question for confirm: true', async () => {
    const { user } = setup(
      defineAction({ id: 'create-order', name: 'Archive', confirm: true, run: async () => null }),
      { action: 'create-order' },
    );
    const group = await form('Archive');
    await user.click(within(group).getByRole('button', { name: 'Archive' }));
    expect(
      await within(group).findByRole('group', { name: 'Go ahead with "Archive"?' }),
    ).toBeInTheDocument();
  });

  it('shows what an ActionError says beside the fields and above the button', async () => {
    const run = vi.fn<Run>(async () => {
      throw new ActionError('The order was not placed.', {
        product: ['Out of stock.', 'Try another.'],
        storeId: 'This store is closed.',
        warehouse: 'Unreachable',
      });
    });
    const { user, live } = setup(orderAction(run));
    const group = await form();
    const product = within(group).getByRole('textbox', { name: 'Product' });
    await user.type(product, 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));

    expect(await within(group).findByText('The order was not placed.')).toBeInTheDocument();
    expect(within(group).getByText('warehouse: Unreachable')).toBeInTheDocument();
    expect(product).toHaveAccessibleDescription('Out of stock. Try another.');
    const store = within(group).getByRole('textbox', { name: 'Store' });
    expect(store).toHaveAccessibleDescription(
      'Where the order goes. Filled in by this page. This store is closed.',
    );
    expect(live()).toHaveTextContent(
      'The order was not placed. warehouse: Unreachable Fix 2 fields to continue.',
    );
    // The first field with an error, in form order, is the locked one.
    await waitFor(() => expect(store).toHaveFocus());
    expect(product).toHaveValue('Tea');
    expect(group.querySelector('[role="alert"]')).toBeNull();

    await user.type(product, '!');
    expect(within(group).queryByText('The order was not placed.')).not.toBeInTheDocument();
    expect(product).toBeValid();
  });

  it('leaves focus alone when a refusal names no field', async () => {
    const { user, live } = setup(
      orderAction(async () => {
        throw new ActionError('Orders are closed for today.');
      }),
    );
    const group = await form();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    const button = within(group).getByRole('button', { name: 'Create order' });
    await user.click(button);
    expect(await within(group).findByText('Orders are closed for today.')).toBeInTheDocument();
    expect(live()).toHaveTextContent(/^Orders are closed for today\.$/);
    expect(button).toHaveFocus();
  });

  it.each([
    ['no message', () => new ActionError('')],
    ['no message and no field messages', () => new ActionError('', {})],
    ['only empty field messages', () => new ActionError('', { product: '' })],
  ])(
    'shows the generic message, without Try again, for an ActionError with %s',
    async (_, make) => {
      const { user, live } = setup(
        orderAction(async () => {
          throw make();
        }),
      );
      const group = await form();
      const product = within(group).getByRole('textbox', { name: 'Product' });
      await user.type(product, 'Tea');
      const button = within(group).getByRole('button', { name: 'Create order' });
      await user.click(button);

      const message = "Couldn't finish this. What you entered is still here, so you can try again.";
      expect(await within(group).findByText(message)).toBeInTheDocument();
      expect(live()).toHaveTextContent(new RegExp(`^${message.replace('.', '\\.')}$`));
      expect(within(group).queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
      expect(product).toHaveValue('Tea');
      expect(product).toBeValid();
      expect(button).toHaveFocus();
    },
  );

  it('shows and says a repeated message once', async () => {
    const logged = vi.spyOn(console, 'error');
    const action = defineAction({
      id: 'create-order',
      name: 'Create order',
      inputSchema: z
        .object({ product: z.string().meta({ title: 'Product' }) })
        .superRefine((_, check) => {
          check.addIssue({ code: 'custom', message: 'Orders are closed today.' });
          check.addIssue({ code: 'custom', message: 'Orders are closed today.' });
        }),
      run: async () => null,
    });
    const { user, live } = setup(action, { action: 'create-order' });
    const group = await form();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea{Enter}');
    expect(await within(group).findAllByText('Orders are closed today.')).toHaveLength(1);
    expect(live()).toHaveTextContent(/^Orders are closed today\.$/);
    expect(logged).not.toHaveBeenCalled();
  });

  it("shows a field's repeated message once", async () => {
    const { user, live } = setup(
      orderAction(async () => {
        throw new ActionError('', { product: ['Out of stock.', 'Out of stock.'] });
      }),
    );
    const group = await form();
    const product = within(group).getByRole('textbox', { name: 'Product' });
    await user.type(product, 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await waitFor(() => expect(product).toHaveAccessibleDescription('Out of stock.'));
    expect(live()).toHaveTextContent(/^Fix 1 field to continue\.$/);
  });

  it("shows the schema's own messages when it refuses what the form let through", async () => {
    const run = vi.fn<Run>(async () => null);
    const action = defineAction({
      id: 'create-order',
      name: 'Invite',
      inputSchema: z.object({ email: z.email('Enter an email address') }),
      run,
    });
    const { user } = setup(action, { action: 'create-order' });
    const group = await form('Invite');
    const email = within(group).getByRole('textbox', { name: 'email' });
    await user.type(email, 'nope{Enter}');
    await waitFor(() => expect(email).toHaveAccessibleDescription('Enter an email address'));
    expect(email).toHaveFocus();
    expect(run).not.toHaveBeenCalled();
  });

  it('shows a generic message with Try again for anything else that is thrown', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('ECONNRESET db-internal-7');
    const run = vi.fn<Run>().mockRejectedValueOnce(failure).mockResolvedValueOnce(null);
    const { user, live } = setup(orderAction(run, { confirm: true }));
    const group = await form();
    const product = within(group).getByRole('textbox', { name: 'Product' });
    await user.type(product, 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await user.click(await within(group).findByRole('button', { name: 'Confirm' }));

    const message = "Couldn't finish this. What you entered is still here, so you can try again.";
    expect(await within(group).findByText(message)).toBeInTheDocument();
    expect(live()).toHaveTextContent(message);
    expect(group).not.toHaveTextContent('ECONNRESET');
    expect(logged).toHaveBeenCalledWith(failure);
    expect(product).toHaveValue('Tea');

    // Try again sends the same values and doesn't ask a second time.
    await user.click(within(group).getByRole('button', { name: 'Try again' }));
    expect(await within(group).findByText('Done')).toBeInTheDocument();
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1]![0]).toMatchObject({ product: 'Tea', storeId: 's1' });
    expect(within(group).getByRole('button', { name: 'Create order' })).toHaveFocus();
  });

  it('is busy while the action runs and ignores a second submit', async () => {
    let finish: () => void = () => {};
    const run = vi.fn<Run>(() => new Promise((resolve) => (finish = () => resolve(null))));
    const { user, live } = setup(orderAction(run));
    const group = await form();
    const product = within(group).getByRole('textbox', { name: 'Product' });
    await user.type(product, 'Tea');
    const button = within(group).getByRole('button', { name: 'Create order' });
    await user.click(button);

    await waitFor(() => expect(group).toHaveAttribute('aria-busy', 'true'));
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    expect(live()).toHaveTextContent('Working…');
    await user.click(button);
    await user.type(product, '{Enter}more');
    expect(product).toHaveValue('Tea');
    expect(run).toHaveBeenCalledTimes(1);

    await act(async () => finish());
    expect(await within(group).findByText('Done')).toBeInTheDocument();
    expect(group).not.toHaveAttribute('aria-busy');
    expect(button).not.toHaveAttribute('aria-disabled');
  });

  it('shows one button for an action without inputs', async () => {
    const run = vi.fn<Run>(async () => null);
    const { user } = setup(defineAction({ id: 'create-order', name: 'Sync now', run }), {
      action: 'create-order',
      inputs: { anything: 'ignored' },
    });
    const group = await form('Sync now');
    expect(within(group).queryByRole('textbox')).not.toBeInTheDocument();
    await user.click(within(group).getByRole('button', { name: 'Sync now' }));
    expect(await within(group).findByText('Done')).toBeInTheDocument();
    expect(run.mock.calls[0]![0]).toEqual({});
  });

  it('says so when the action is not registered', async () => {
    const { user } = setup(null, bound, { defaultMode: 'edit' });
    // The tile can still be opened in the wizard, once react-grid-layout's grid brings the tile
    // controls (decision 197).
    const edit = await screen.findByRole('button', { name: 'Edit New order' });
    expect(
      await screen.findByText('The action "create-order" isn\'t registered.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create order' })).not.toBeInTheDocument();
    await user.click(edit);
    expect(await screen.findByRole('dialog', { name: 'Edit widget' })).toBeInTheDocument();
  });

  it("shows the existing message for options that don't fit", async () => {
    setup(
      orderAction(async () => null),
      { action: '', inputs: { storeId: bind('storeId') } },
    );
    expect(
      await screen.findByText("This widget's settings aren't valid. Edit the widget to fix them."),
    ).toBeInTheDocument();
  });

  it('waits for a bound value and keeps what was typed meanwhile', async () => {
    const run = vi.fn<Run>(async () => null);
    const options = {
      action: 'create-order',
      inputs: { storeId: bind('storeId'), note: bindVariable('region') },
    };
    const { user, rerender } = setup(orderAction(run), options, {
      dashboard: dashboardWith(options, { variables }),
      initialVariables: { region: 'eu' },
    });
    const group = await form();
    const note = within(group).getByRole('textbox', { name: 'Note' });
    expect(note).toHaveValue('eu');
    expect(note).toHaveAttribute('readonly');
    expect(note).toHaveAccessibleDescription('Follows the Region filter.');
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');

    // The bound value follows the filter.
    await user.selectOptions(screen.getByRole('combobox', { name: 'Region' }), 'us');
    expect(note).toHaveValue('us');

    rerender({
      dashboard: dashboardWith(options, { variables }),
      initialVariables: { region: 'eu' },
      context: {},
    });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Region' }), '');
    expect(await screen.findByText('Waiting for storeId, Region')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create order' })).not.toBeInTheDocument();

    rerender({
      dashboard: dashboardWith(options, { variables }),
      initialVariables: { region: 'eu' },
      context: { storeId: 's2' },
    });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Region' }), 'eu');
    const back = await form();
    expect(within(back).getByRole('textbox', { name: 'Product' })).toHaveValue('Tea');
    await user.click(within(back).getByRole('button', { name: 'Create order' }));
    await within(back).findByText('Done');
    expect(run.mock.calls[0]![0]).toMatchObject({ storeId: 's2', note: 'eu', product: 'Tea' });
  });

  it('sends fixed and bound values the viewer cannot see or change', async () => {
    const run = vi.fn<Run>(async () => null);
    const { user } = setup(
      orderAction(run),
      {
        action: 'create-order',
        inputs: {
          storeId: bind('storeId'),
          gift: bind('vip'),
          quantity: 5,
          note: { nested: true },
          items: ['a', 'b'],
          unknown: 'dropped',
        },
      },
      { context: { storeId: 's1', vip: true } },
    );
    const group = await form();
    // Every locked input is read-only text, whatever its kind.
    expect(within(group).getByRole('textbox', { name: 'Gift' })).toHaveValue('Yes');
    const quantity = within(group).getByRole('textbox', { name: 'Quantity' });
    expect(quantity).toHaveValue('5');
    expect(quantity).not.toHaveAccessibleDescription();
    expect(within(group).getByRole('textbox', { name: 'Note' })).toHaveValue('');
    expect(within(group).queryByRole('checkbox')).not.toBeInTheDocument();

    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    // The object bound to `note` isn't text, so the schema refuses it under that field.
    await waitFor(() => expect(within(group).getByRole('textbox', { name: 'Note' })).toBeInvalid());
    expect(run).not.toHaveBeenCalled();
  });

  it('shows No for a bound false and sends a bound array without showing it', async () => {
    const run = vi.fn<Run>(async () => null);
    const { user } = setup(
      orderAction(run),
      {
        action: 'create-order',
        inputs: { storeId: bind('storeId'), gift: false, items: ['a'], unknown: 'dropped' },
      },
      { context: { storeId: 's1' } },
    );
    const group = await form();
    expect(within(group).getByRole('textbox', { name: 'Gift' })).toHaveValue('No');
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await within(group).findByText('Done');
    expect(run.mock.calls[0]![0]).toEqual({
      storeId: 's1',
      product: 'Tea',
      quantity: 1,
      gift: false,
      items: ['a'],
    });
  });

  it('never runs while the dashboard is being edited', async () => {
    const run = vi.fn<Run>(async () => null);
    const { user, rerender } = setup(orderAction(run, { confirm: true }), bound, { mode: 'view' });
    const group = await form();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    expect(await within(group).findByRole('group')).toBeInTheDocument();

    rerender({ mode: 'edit' });
    const editing = await form();
    // The open question is gone, and the form is a preview nothing in it can be used.
    expect(within(editing).queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    expect(editing).toHaveTextContent("Forms don't run while you're editing.");
    const button = within(editing).getByRole('button', { name: 'Create order' });
    expect(button).toBeDisabled();
    expect(within(editing).getByRole('textbox', { name: 'Product' })).toBeDisabled();
    expect(within(editing).getByRole('textbox', { name: 'Store' })).toBeDisabled();
    fireEvent.click(button);
    fireEvent.keyDown(within(editing).getByRole('textbox', { name: 'Product' }), { key: 'Enter' });
    expect(run).not.toHaveBeenCalled();

    rerender({ mode: 'view' });
    const viewing = await form();
    expect(within(viewing).queryByRole('group')).not.toBeInTheDocument();
    expect(within(viewing).getByRole('textbox', { name: 'Product' })).toHaveValue('Tea');
    expect(within(viewing).getByRole('button', { name: 'Create order' })).toBeEnabled();
  });

  it('still refetches, but shows nothing, when a run ends after editing started', async () => {
    let finish: () => void = () => {};
    const run = vi.fn<Run>(() => new Promise((resolve) => (finish = () => resolve(null))));
    const { user, rerender, live, query } = setup(orderAction(run), bound, { mode: 'view' });
    const group = await form();
    await screen.findByText('count 1');
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await waitFor(() => expect(run).toHaveBeenCalled());

    rerender({ mode: 'edit' });
    await act(async () => finish());
    expect(await screen.findByText('count 2')).toBeInTheDocument();
    expect(query).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Done')).not.toBeInTheDocument();
    expect(live()).not.toHaveTextContent('done');
    expect(run.mock.calls[0]![1].signal.aborted).toBe(false);

    rerender({ mode: 'view' });
    expect(screen.queryByText('Done')).not.toBeInTheDocument();
  });

  // The first Edit downloads react-grid-layout's grid, which takes over from the CSS grid. The
  // tiles stay mounted through that (decision 197).
  it('keeps what was typed, and fetches nothing again, when the first Edit brings the grid', async () => {
    const run = vi.fn<Run>(async () => null);
    const { user, rerender, query } = setup(orderAction(run), bound, { mode: 'view' });
    const group = await form();
    await screen.findByText('count 1');
    const product = () => within(group).getByRole('textbox', { name: 'Product' });
    await user.type(product(), 'Tea');

    rerender({ mode: 'edit' });
    await screen.findByRole('button', { name: 'Move New order' });
    expect(document.querySelector('.react-grid-layout')).not.toBeNull();
    expect(group.isConnected).toBe(true);
    expect(product()).toHaveValue('Tea');
    // Long enough for a request to have gone out, had the tiles been mounted again.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(query).toHaveBeenCalledTimes(1);

    rerender({ mode: 'view' });
    expect(await form()).toBe(group);
    expect(product()).toHaveValue('Tea');
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('lets a run finish, and refetches once, when the first Edit brings the grid mid-run', async () => {
    let finish: () => void = () => {};
    const run = vi.fn<Run>(() => new Promise((resolve) => (finish = () => resolve(null))));
    const { user, rerender, query } = setup(orderAction(run), bound, { mode: 'view' });
    const group = await form();
    await screen.findByText('count 1');
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await waitFor(() => expect(run).toHaveBeenCalled());

    rerender({ mode: 'edit' });
    await screen.findByRole('button', { name: 'Move New order' });
    expect(run.mock.calls[0]![1].signal.aborted).toBe(false);
    expect(query).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    // The run's invalidation is the only new request.
    expect(await screen.findByText('count 2')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(query).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[0]![1].signal.aborted).toBe(false);
  });

  it('empties the live region when editing starts mid-run, and resets after a write', async () => {
    let finish: () => void = () => {};
    const run = vi.fn<Run>(() => new Promise((resolve) => (finish = () => resolve(null))));
    const { user, rerender, live } = setup(orderAction(run), bound, { mode: 'view' });
    const group = await form();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await waitFor(() => expect(live()).toHaveTextContent('Working…'));

    rerender({ mode: 'edit' });
    await waitFor(() => expect(live()).toHaveTextContent(/^$/));
    await act(async () => finish());
    const editing = await form();
    await waitFor(() =>
      expect(within(editing).getByRole('textbox', { name: 'Product' })).toHaveValue(''),
    );
    expect(live()).toHaveTextContent(/^$/);

    rerender({ mode: 'view' });
    const viewing = await form();
    expect(within(viewing).getByRole('textbox', { name: 'Product' })).toHaveValue('');
    expect(screen.queryByText('Done')).not.toBeInTheDocument();
    expect(live()).toHaveTextContent(/^$/);
  });

  it('keeps the values, and shows nothing, when a refusal ends after editing started', async () => {
    let refuse: () => void = () => {};
    const run = vi.fn<Run>(
      () => new Promise((_, reject) => (refuse = () => reject(new ActionError('Closed.')))),
    );
    const { user, rerender, live } = setup(orderAction(run), bound, { mode: 'view' });
    const group = await form();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await waitFor(() => expect(run).toHaveBeenCalled());

    rerender({ mode: 'edit' });
    await act(async () => refuse());
    rerender({ mode: 'view' });
    const viewing = await form();
    expect(within(viewing).getByRole('textbox', { name: 'Product' })).toHaveValue('Tea');
    expect(within(viewing).queryByText('Closed.')).not.toBeInTheDocument();
    expect(live()).toHaveTextContent(/^$/);
    expect(within(viewing).getByRole('button', { name: 'Create order' })).toBeEnabled();
  });

  it('aborts a run only when the tile goes away, also under StrictMode', async () => {
    let finish: () => void = () => {};
    const run = vi.fn<Run>(() => new Promise((resolve) => (finish = () => resolve(null))));
    const user = userEvent.setup();
    const view = render(
      <StrictMode>
        <Dashboard
          dashboard={dashboardWith(bound)}
          widgetTypes={[echo, formWidget]}
          dataSources={[
            defineDataSource({
              id: 'orders',
              name: 'Orders',
              returns: 'scalar',
              query: async () => ({ value: 1 }),
            }),
          ]}
          actions={[orderAction(run)]}
          context={{ storeId: 's1' }}
        />
      </StrictMode>,
    );
    const group = await form();
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea');
    await user.click(within(group).getByRole('button', { name: 'Create order' }));
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    const { signal } = run.mock.calls[0]![1];
    expect(signal.aborted).toBe(false);
    view.unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => finish());
  });

  it('takes its strings from the labels prop', async () => {
    const { user } = setup(
      orderAction(async () => null),
      bound,
      {
        labels: {
          actionDone: 'Listo',
          formOptional: (label) => `${label} (opcional)`,
          formFromContext: 'De esta página.',
        },
      },
    );
    const group = await form();
    expect(within(group).getByRole('textbox', { name: 'Note (opcional)' })).toBeInTheDocument();
    expect(within(group).getByRole('textbox', { name: 'Store' })).toHaveAccessibleDescription(
      'Where the order goes. De esta página.',
    );
    await user.type(within(group).getByRole('textbox', { name: 'Product' }), 'Tea{Enter}');
    expect(await within(group).findByText('Listo')).toBeInTheDocument();
  });

  it('can be renamed by spreading, and a broken action fails when the dashboard mounts', async () => {
    setup(
      orderAction(async () => null),
      bound,
      {
        dashboard: {
          ...dashboardWith(bound),
          widgets: [{ id: 'form-1', type: 'form', queries: [], options: bound as never }],
        },
        widgetTypes: [echo, { ...formWidget, name: 'Formulario' }],
      },
    );
    expect(await screen.findByRole('heading', { name: 'Formulario' })).toBeInTheDocument();

    const action = orderAction(async () => null);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() =>
      render(
        <Dashboard
          dashboard={dashboardWith(bound)}
          widgetTypes={[formWidget]}
          dataSources={[]}
          actions={[action, action]}
        />,
      ),
    ).toThrow('Duplicate action id "create-order"');
  });
});

describe('untrusted form inputs', () => {
  const schemaKeys = ['storeId', 'note', 'count'];
  const key = fc.oneof(
    fc.constantFrom(...schemaKeys, '__proto__', 'constructor', 'toString', 'hasOwnProperty'),
    fc.string({ maxLength: 6 }),
  );
  const leaf = fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null));
  const nested = fc.oneof(
    fc.dictionary(key, leaf, { maxKeys: 3 }),
    fc.array(leaf, { maxLength: 3 }),
    key.map((path) => ({ $ctx: path })),
    key.map((name) => ({ $var: name })),
    fc.tuple(key, leaf).map(([path, fallback]) => ({ $ctx: path, default: fallback })),
    key.map((path) => ({ $ctx: path, default: { $var: path, __proto__: { polluted: true } } })),
  );
  // Through JSON, as a saved dashboard arrives: `__proto__` becomes an ordinary own key.
  const inputs = fc
    .dictionary(key, fc.oneof(leaf, nested), { maxKeys: 6 })
    .map((value) => JSON.parse(JSON.stringify(value)) as Record<string, JsonValue>);
  const withProto = fc
    .tuple(inputs, fc.oneof(leaf, nested))
    .map(
      ([value, proto]) =>
        JSON.parse(
          `{"__proto__":${JSON.stringify(proto)},${JSON.stringify(value).slice(1)}`.replace(
            /,}$/,
            '}',
          ),
        ) as Record<string, JsonValue>,
    );

  it('always shows and says something for an ActionError, each message once', async () => {
    const text = fc.constantFrom('', 'Closed.', 'Out of stock.', 'product: Closed.');
    const messages = fc.oneof(
      text,
      fc.array(fc.oneof(text, fc.integer(), fc.constant(null)), { maxLength: 3 }),
      fc.integer(),
      fc.constant(null),
    );
    const fieldErrors = fc.oneof(
      fc.dictionary(
        fc.constantFrom('product', 'quantity', 'warehouse', '__proto__', ''),
        messages,
        { maxKeys: 4 },
      ),
      fc.constant(undefined),
    );
    const failure = "Couldn't finish this. What you entered is still here, so you can try again.";
    await fc.assert(
      fc.asyncProperty(text, fieldErrors, async (message, errors) => {
        const logged = vi.spyOn(console, 'error');
        const action = orderAction(async () => {
          throw new ActionError(message, errors as never);
        });
        const view = render(
          <Dashboard
            dashboard={dashboardWith(bound)}
            widgetTypes={[echo, formWidget]}
            dataSources={[
              defineDataSource({
                id: 'orders',
                name: 'Orders',
                returns: 'scalar',
                query: async () => ({ value: 1 }),
              }),
            ]}
            actions={[action]}
            context={{ storeId: 's1' }}
          />,
        );
        try {
          const group = await form();
          const product = within(group).getByRole('textbox', { name: 'Product' });
          fireEvent.change(product, { target: { value: 'Tea' } });
          fireEvent.click(within(group).getByRole('button', { name: 'Create order' }));
          const live = view.container.querySelector('[aria-live="polite"]')!;
          await waitFor(() => expect(live.textContent).not.toMatch(/^(|Working…)$/));
          const shown = [...group.querySelectorAll('svg + div > p')].map((p) => p.textContent);
          expect(new Set(shown).size).toBe(shown.length);
          const described = [product, within(group).getByRole('spinbutton')].map(
            (input) => input.getAttribute('aria-invalid') === 'true',
          );
          // Something is on screen: a message above the button, or one beside a field.
          expect(shown.length > 0 || described.some(Boolean)).toBe(true);
          if (shown.includes(failure)) expect(shown).toEqual([failure]);
          // Each shown message is said once, then how many fields need fixing.
          expect(live.textContent!.replace(/ ?Fix \d+ fields? to continue\.$/, '')).toBe(
            shown.join(' '),
          );
          expect(within(group).queryByRole('button', { name: 'Try again' })).toBeNull();
          expect(logged).not.toHaveBeenCalled();
        } finally {
          view.unmount();
          logged.mockRestore();
        }
      }),
      { numRuns: 30 },
    );
  }, 60_000);

  it('never throws, pollutes Object.prototype or reaches run outside the schema', async () => {
    const before = Object.getOwnPropertyNames(Object.prototype).sort();
    await fc.assert(
      fc.asyncProperty(fc.oneof(inputs, withProto), async (saved) => {
        const run = vi.fn<Run>(async () => null);
        const action = defineAction({
          id: 'create-order',
          name: 'Go',
          // A loose object passes unknown keys on to `run`, so only the tile keeps them out.
          inputSchema: z.looseObject({
            storeId: z.unknown().optional(),
            note: z.unknown().optional(),
            count: z.unknown().optional(),
          }),
          run,
        });
        const view = render(
          <Dashboard
            dashboard={dashboardWith({ action: 'create-order', inputs: saved })}
            widgetTypes={[echo, formWidget]}
            dataSources={[
              defineDataSource({
                id: 'orders',
                name: 'Orders',
                returns: 'scalar',
                query: async () => ({ value: 1 }),
              }),
            ]}
            actions={[action]}
            context={{ storeId: 's1', constructor: 'c', note: { deep: 1 } }}
          />,
        );
        try {
          // The tile shows its form, or says what it is waiting for.
          const shown = await screen.findByText(/^(Go|Waiting for .*)$/);
          if (shown.tagName === 'BUTTON') {
            fireEvent.click(shown);
            await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
            const sent = run.mock.calls[0]![0];
            for (const name of Reflect.ownKeys(sent)) expect(schemaKeys).toContain(name);
            expect(Object.getPrototypeOf(sent)).toBe(Object.prototype);
            // A bound or fixed value is what was saved, never something else.
            for (const name of Object.keys(sent)) expect(Object.hasOwn(saved, name)).toBe(true);
          } else {
            expect(run).not.toHaveBeenCalled();
          }
          expect(({} as Record<string, unknown>).polluted).toBeUndefined();
          expect(Object.getOwnPropertyNames(Object.prototype).sort()).toEqual(before);
        } finally {
          view.unmount();
        }
      }),
      { numRuns: 40 },
    );
  }, 60_000);
});
