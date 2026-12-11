import {
  ActionError,
  Dashboard,
  defineAction,
  formWidget,
  type DashboardJson,
} from '@tileloom/react';
import { kpi, table } from '@tileloom/widgets';
import * as z from 'zod';
import '@tileloom/react/styles.css';
import { orderCount, orderList, postOrder, PRODUCTS } from './orders';

const createOrder = defineAction({
  id: 'create-order',
  name: 'Create order',
  // Shown at the top of the form.
  description: 'Adds an order to the Latest orders table.',
  inputSchema: z.object({
    product: z.enum(PRODUCTS).meta({ title: 'Product' }),
    // A default is the field's starting value.
    quantity: z.number().int().min(1).max(20).default(1).meta({ title: 'Quantity' }),
  }),
  invalidates: ['order-count', 'order-list'],
  // 1. Ask before running. `true` asks a default question instead.
  confirm: 'Place this order?',
  async run(input) {
    const response = await postOrder(input);
    // 2. The API refused the input. An ActionError's message and field messages are shown
    //    to the viewer. Anything else thrown here shows a generic message.
    if (response.status === 422) {
      throw new ActionError('The order was not placed.', response.errors);
    }
  },
});

const actions = [createOrder];

const dashboard: DashboardJson = {
  version: 2,
  title: 'Orders',
  layout: {
    lg: [
      { i: 'new-order', x: 0, y: 0, w: 4, h: 8 },
      { i: 'count', x: 4, y: 0, w: 8, h: 2 },
      { i: 'orders', x: 4, y: 2, w: 8, h: 6 },
    ],
  },
  widgets: [
    {
      id: 'new-order',
      type: 'form',
      title: 'New order',
      queries: [],
      options: { action: 'create-order' },
    },
    {
      id: 'count',
      type: 'kpi',
      title: 'Orders',
      queries: [{ slot: 'value', dataSourceId: 'order-count' }],
    },
    {
      id: 'orders',
      type: 'table',
      title: 'Latest orders',
      queries: [{ slot: 'rows', dataSourceId: 'order-list' }],
    },
  ],
};

export default function App() {
  return (
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[kpi, table, formWidget]}
      dataSources={[orderCount, orderList]}
      actions={actions}
      canEdit={false}
    />
  );
}
