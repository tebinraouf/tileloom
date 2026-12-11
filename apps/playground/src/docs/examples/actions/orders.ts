import { defineDataSource } from '@tileloom/react';
import * as z from 'zod';

// Sample orders, kept in memory. In your app this list lives behind your API:
// the data sources below read it, and addOrder and postOrder stand in for POST /orders.
export const PRODUCTS = ['Espresso beans', 'Filter papers', 'Grinder', 'Kettle', 'Mug'] as const;

type Region = 'north' | 'south';

export interface Order {
  id: string;
  product: string;
  quantity: number;
  region: Region;
}

export interface NewOrder {
  product: string;
  quantity: number;
  region?: Region;
}

const ORDERS: Order[] = [
  { id: '#1001', product: 'Mug', quantity: 2, region: 'north' },
  { id: '#1002', product: 'Espresso beans', quantity: 1, region: 'south' },
  { id: '#1003', product: 'Filter papers', quantity: 4, region: 'north' },
];
let nextId = 1004;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A write that always works. */
export async function addOrder({ product, quantity, region = 'north' }: NewOrder): Promise<Order> {
  await wait(400);
  const order = { id: `#${nextId++}`, product, quantity, region };
  ORDERS.push(order);
  return order;
}

export type OrderResponse =
  { status: 201; order: Order } | { status: 422; errors: Record<string, string> };

/** A write that can say no, like a real API: no Grinders in stock, and Kettle orders crash. */
export async function postOrder(order: NewOrder): Promise<OrderResponse> {
  await wait(400);
  if (order.product === 'Grinder') {
    return { status: 422, errors: { product: 'Grinder is out of stock.' } };
  }
  if (order.product === 'Kettle') {
    throw new Error('orders-db-2: connection reset');
  }
  return { status: 201, order: await addOrder(order) };
}

/** Removes the newest order. Resolves to false when there was none. */
export async function deleteLastOrder(): Promise<boolean> {
  await wait(400);
  return ORDERS.pop() !== undefined;
}

// `region` is optional: a widget that leaves it out gets every order.
const paramsSchema = z.object({
  region: z.enum(['north', 'south']).optional().meta({ title: 'Region' }),
});

const matching = ({ region }: z.infer<typeof paramsSchema>) =>
  ORDERS.filter((order) => !region || order.region === region);

export const orderCount = defineDataSource({
  id: 'order-count',
  name: 'Number of orders',
  returns: 'scalar',
  paramsSchema,
  async query(params) {
    return { value: matching(params).length };
  },
});

export const orderList = defineDataSource({
  id: 'order-list',
  name: 'Order list',
  returns: 'table',
  paramsSchema,
  async query(params) {
    return {
      columns: [
        { key: 'id', label: 'Order', type: 'string' },
        { key: 'product', label: 'Product', type: 'string' },
        { key: 'quantity', label: 'Quantity', type: 'number' },
        { key: 'region', label: 'Region', type: 'string' },
      ],
      // Newest first, so a new order shows up at the top.
      rows: matching(params)
        .map(({ id, product, quantity, region }) => ({ id, product, quantity, region }))
        .reverse(),
    };
  },
});
