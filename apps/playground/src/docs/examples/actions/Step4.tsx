import { useState } from 'react';
import {
  Dashboard,
  defineAction,
  formWidget,
  type DashboardJson,
  type InputComponents,
} from '@tileloom/react';
import { kpi, table } from '@tileloom/widgets';
import * as z from 'zod';
import '@tileloom/react/styles.css';
import { DateInput, Stepper } from './inputs';
import { addOrder, orderCount, orderList, PRODUCTS } from './orders';

const createOrder = defineAction({
  id: 'create-order',
  name: 'Create order',
  inputSchema: z.object({
    product: z.enum(PRODUCTS).meta({ title: 'Product' }),
    quantity: z.number().int().min(1).max(20).default(1).meta({ title: 'Quantity' }),
    // 1. A string that must be a date such as 2027-01-31. Its format is "date".
    deliverOn: z.iso.date().meta({ title: 'Deliver on' }),
  }),
  invalidates: ['order-count', 'order-list'],
  async run({ product, quantity, deliverOn }) {
    // The sample orders have no date column, so the date goes into the product name.
    await addOrder({ product: `${product}, due ${deliverOn}`, quantity });
  },
});

const actions = [createOrder];

// 2. Your components, by field type (number) or by format (date). The Product select has
//    no entry, so it stays tileloom's. Define this once, outside the component.
const inputComponents: InputComponents = { number: Stepper, date: DateInput };

const starter: DashboardJson = {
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
  const [saved, setSaved] = useState(starter);

  return (
    <Dashboard
      dashboard={saved}
      widgetTypes={[kpi, table, formWidget]}
      dataSources={[orderCount, orderList]}
      actions={actions}
      // 3. One prop. The form tile and the add-widget wizard both use it.
      inputComponents={inputComponents}
      canEdit
      onSave={setSaved}
    />
  );
}
