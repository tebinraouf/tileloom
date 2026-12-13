import { useState } from 'react';
import {
  bindVariable,
  Dashboard,
  defineAction,
  formWidget,
  type DashboardJson,
  type InputComponents,
} from '@tileloom/react';
import { kpi, table } from '@tileloom/widgets';
import * as z from 'zod';
import '@tileloom/react/styles.css';
import { BoxInput } from './box-input';
import { DateInput } from './inputs';
import { addOrder, orderCount, orderList, PRODUCTS } from './orders';
import { PillSelect } from './select';

const createOrder = defineAction({
  id: 'create-order',
  name: 'Create order',
  inputSchema: z.object({
    product: z.enum(PRODUCTS).meta({ title: 'Product' }),
    quantity: z.number().int().min(1).max(20).default(1).meta({ title: 'Quantity' }),
    deliverOn: z.iso.date().meta({ title: 'Deliver on' }),
    // 1. A text field, so the form has one of each kind for BoxInput.
    note: z.string().max(30).default('').meta({ title: 'Note' }),
  }),
  invalidates: ['order-count', 'order-list'],
  async run({ product, quantity, deliverOn, note }) {
    const name = `${product}, due ${deliverOn}`;
    await addOrder({ product: note ? `${name} (${note})` : name, quantity });
  },
});

const actions = [createOrder];

// 2. One component under two keys. It switches on kind to draw a text or a number box.
const inputComponents: InputComponents = {
  text: BoxInput,
  number: BoxInput,
  date: DateInput,
  select: PillSelect,
};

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
      // 3. A taller form tile, for the new field.
      { i: 'new-order', x: 0, y: 0, w: 4, h: 10 },
      { i: 'count', x: 4, y: 0, w: 8, h: 2 },
      { i: 'orders', x: 4, y: 2, w: 8, h: 8 },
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
      inputComponents={inputComponents}
      canEdit
      onSave={setSaved}
    />
  );
}
