import { fn } from 'storybook/test';
import * as z from 'zod';
import {
  bind,
  bindVariable,
  defineDataSource,
  type Dashboard as DashboardJson,
  type JsonValue,
} from '@tileloom/core';
import { ActionError, defineAction } from '@tileloom/core/actions';
import preview from '../../../../.storybook/preview';
import { Dashboard } from '../Dashboard';
import { formWidget, type FormOptions } from '../form-widget';
import { defineWidgetType, type WidgetProps } from '../widget-type';

// Sample code only. A real action calls the app's API, and the server checks permission there.
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

// Stands in for the server: what the actions write and the data source reads.
const placed: { product: string; quantity: number }[] = [];

const orders = defineDataSource({
  id: 'orders',
  name: 'Orders',
  returns: 'scalar',
  async query(_, { signal }) {
    await wait(400, signal);
    return { value: placed.reduce((sum, order) => sum + order.quantity, 0) };
  },
});

function Count({ data }: WidgetProps) {
  const result = data.value?.[0];
  if (result?.shape !== 'scalar') return null;
  return <p className="tl:text-4xl tl:font-semibold">{String(result.data.value)}</p>;
}

const countType = defineWidgetType({
  type: 'count',
  name: 'Count',
  inputs: { value: { shapes: ['scalar'] } },
  component: Count,
});

const inputSchema = z.object({
  storeId: z.string().meta({ title: 'Store' }),
  region: z.enum(['eu', 'us']).default('eu').meta({ title: 'Region' }),
  product: z.string().min(1).meta({ title: 'Product', description: 'A product name.' }),
  quantity: z.number().int().min(1).default(1).meta({ title: 'Quantity' }),
  gift: z.boolean().default(false).meta({ title: 'Gift wrap' }),
});

const createOrder = defineAction({
  id: 'create-order',
  name: 'Create order',
  description: 'Adds an order to the current store.',
  inputSchema,
  invalidates: ['orders'],
  async run({ product, quantity }, { signal }) {
    await wait(700, signal);
    placed.push({ product, quantity });
  },
});

const placeOrder = defineAction({
  ...createOrder,
  confirm: 'Place this order?',
});

const outOfStock = defineAction({
  ...createOrder,
  async run(_, { signal }) {
    await wait(500, signal);
    throw new ActionError('The order was not placed.', {
      product: 'Out of stock.',
      storeId: 'This store takes no orders today.',
    });
  },
});

let attempts = 0;
const flaky = defineAction({
  ...createOrder,
  async run(input, context) {
    await wait(500, context.signal);
    // Fails every other time, so Try again can be seen to work.
    if (attempts++ % 2 === 0) throw new Error('HTTP 503 from orders-internal');
    return createOrder.run(input, context);
  },
});

const syncNow = defineAction({
  id: 'create-order',
  name: 'Sync orders',
  description: 'Fetches the latest orders from the warehouse.',
  invalidates: ['orders'],
  run: (_, { signal }) => wait(700, signal),
});

function dashboardWith(
  options: FormOptions | Record<string, JsonValue>,
  extra: Partial<DashboardJson> = {},
): DashboardJson {
  return {
    version: 2,
    title: 'Orders',
    layout: {
      lg: [
        { i: 'form', x: 0, y: 0, w: 4, h: 9 },
        { i: 'count', x: 4, y: 0, w: 4, h: 3 },
      ],
    },
    widgets: [
      { id: 'form', type: 'form', title: 'New order', queries: [], options: options as never },
      {
        id: 'count',
        type: 'count',
        title: 'Units ordered',
        queries: [{ slot: 'value', dataSourceId: 'orders' }],
      },
    ],
    ...extra,
  };
}

const boundToPage = { action: 'create-order', inputs: { storeId: bind('storeId') } };

const meta = preview.meta({
  title: 'Dashboard/Form tile',
  component: Dashboard,
  args: {
    dashboard: dashboardWith(boundToPage),
    widgetTypes: [countType, formWidget],
    dataSources: [orders],
    actions: [createOrder],
    context: { storeId: 'harbor' },
    contextSchema: z.object({ storeId: z.string().meta({ title: 'store' }) }),
  },
  parameters: {
    docs: {
      description: {
        component:
          "A form tile runs one of the actions passed to `<Dashboard actions>`. Its form is generated from the action's `inputSchema`. Registering an action is not access control: `run` must still check permission on the server.",
      },
    },
  },
});

/**
 * Store follows the page, so it is shown read-only. Fill in a product and submit, with the button
 * or with Enter in a field: the action runs, the form resets and "Units ordered" fetches again,
 * because the action lists `orders` in `invalidates`.
 */
export const Default = meta.story({});

/**
 * Two bound inputs. Store comes from the page's context and Region from the Region filter above
 * the grid. Change the filter and the form's value follows it. Viewers can't edit either.
 */
export const BoundInputs = meta.story({
  args: {
    dashboard: dashboardWith(
      {
        action: 'create-order',
        inputs: { storeId: bind('storeId'), region: bindVariable('region') },
      },
      {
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
        ],
      },
    ),
  },
});

/**
 * An action with `confirm` asks before it runs. The question replaces the button, and focus
 * goes to the question, not to Confirm, so holding Enter can't confirm by accident. Escape or
 * Cancel goes back.
 */
export const Confirm = meta.story({
  args: { actions: [placeOrder] },
});

/**
 * `run` throws an `ActionError` with a message for each of two fields. The messages show under
 * the fields, the error's own message shows above the button, and what was typed stays.
 */
export const Rejected = meta.story({
  args: { actions: [outOfStock] },
});

/**
 * `run` throws something that isn't an `ActionError`. Viewers get a generic message and Try
 * again, and never the thrown error's text. Here the second attempt works.
 */
export const UnexpectedError = meta.story({
  args: { actions: [flaky] },
});

/** An action without an `inputSchema` needs nothing filled in, so the tile is one button. */
export const NoInputs = meta.story({
  args: {
    actions: [syncNow],
    dashboard: dashboardWith({ action: 'create-order' }),
  },
});

/**
 * The saved dashboard names an action the host didn't register, for example because this user
 * may not run it. The tile says so and offers nothing to submit.
 */
export const UnregisteredAction = meta.story({
  args: { actions: [] },
});

/**
 * Region is bound to a filter that has no default, so the tile waits until a viewer picks a
 * region. Anything typed before the filter is cleared again is still there afterwards.
 */
export const WaitingForFilter = meta.story({
  args: {
    dashboard: dashboardWith(
      {
        action: 'create-order',
        inputs: { storeId: bind('storeId'), region: bindVariable('region') },
      },
      {
        variables: [
          {
            name: 'region',
            type: 'select',
            label: 'Region',
            options: [{ value: 'eu' }, { value: 'us' }],
          },
        ],
      },
    ),
  },
});

/**
 * Actions never run while a dashboard is being edited: the form is a disabled preview. The
 * pencil opens the wizard, where step 2 picks the action and where each input comes from.
 */
export const EditMode = meta.story({
  args: { defaultMode: 'edit', onSave: fn(), onChange: fn() },
});
