import { Dashboard, defineAction, formWidget, type DashboardJson } from '@tileloom/react';
import { kpi, table } from '@tileloom/widgets';
import * as z from 'zod';
import '@tileloom/react/styles.css';
import { addOrder, orderCount, orderList, PRODUCTS } from './orders';

// 1. An action is a schema and a function. The form is generated from the schema.
const createOrder = defineAction({
  id: 'create-order',
  name: 'Create order',
  inputSchema: z.object({
    product: z.enum(PRODUCTS).meta({ title: 'Product' }),
    quantity: z.number().int().min(1).max(20).meta({ title: 'Quantity' }),
  }),
  // The data sources this action changes. Tiles that read them reload after a success.
  invalidates: ['order-count', 'order-list'],
  // `input` has passed the schema. Here you call your API.
  async run(input) {
    await addOrder(input);
  },
});

// Defined once, outside the component, like dataSources.
const actions = [createOrder];

const dashboard: DashboardJson = {
  version: 2,
  title: 'Orders',
  layout: {
    lg: [
      { i: 'new-order', x: 0, y: 0, w: 4, h: 6 },
      { i: 'count', x: 4, y: 0, w: 8, h: 2 },
      { i: 'orders', x: 4, y: 2, w: 8, h: 6 },
    ],
  },
  widgets: [
    // 2. A form tile names the action it runs. It reads no data, so `queries` is empty.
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
      // 3. Pass both: the form tile as a widget type, and the actions it may run.
      widgetTypes={[kpi, table, formWidget]}
      dataSources={[orderCount, orderList]}
      actions={actions}
      canEdit={false}
    />
  );
}
