import { useState } from 'react';
import {
  ActionError,
  bindVariable,
  Dashboard,
  defineAction,
  formWidget,
  type DashboardJson,
} from '@tileloom/react';
import { kpi, table } from '@tileloom/widgets';
import * as z from 'zod';
import '@tileloom/react/styles.css';
import { deleteLastOrder, orderCount, orderList, postOrder, PRODUCTS } from './orders';

const createOrder = defineAction({
  id: 'create-order',
  name: 'Create order',
  inputSchema: z.object({
    // 1. A new input. Without a binding the form would show a Region select for it.
    region: z.enum(['north', 'south']).meta({ title: 'Region' }),
    product: z.enum(PRODUCTS).meta({ title: 'Product' }),
    quantity: z.number().int().min(1).max(20).default(1).meta({ title: 'Quantity' }),
  }),
  invalidates: ['order-count', 'order-list'],
  async run(input) {
    const response = await postOrder(input);
    if (response.status === 422) {
      throw new ActionError('The order was not placed.', response.errors);
    }
  },
});

// An action without a schema takes no input. Its tile is one button.
const removeLastOrder = defineAction({
  id: 'remove-last-order',
  name: 'Remove last order',
  invalidates: ['order-count', 'order-list'],
  confirm: true,
  async run() {
    if (!(await deleteLastOrder())) throw new ActionError('There is no order to remove.');
  },
});

const actions = [createOrder, removeLastOrder];

const starter: DashboardJson = {
  version: 2,
  title: 'Orders',
  variables: [
    {
      name: 'region',
      type: 'select',
      label: 'Region',
      default: 'north',
      options: [
        { value: 'north', label: 'North' },
        { value: 'south', label: 'South' },
      ],
    },
  ],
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
      options: {
        action: 'create-order',
        // 2. The region input follows the Region filter. Viewers see it but can't change it.
        inputs: { region: { $var: 'region' } },
      },
    },
    {
      id: 'count',
      type: 'kpi',
      title: 'Orders',
      queries: [
        { slot: 'value', dataSourceId: 'order-count', params: { region: bindVariable('region') } },
      ],
    },
    {
      id: 'orders',
      type: 'table',
      title: 'Latest orders',
      queries: [
        { slot: 'rows', dataSourceId: 'order-list', params: { region: bindVariable('region') } },
      ],
    },
  ],
};

export default function App() {
  const [saved, setSaved] = useState(starter);

  return (
    <Dashboard
      dashboard={saved}
      widgetTypes={[kpi, table, formWidget]}
      dataSources={[orderCount, orderList]}
      actions={actions}
      canEdit
      onSave={setSaved}
    />
  );
}
