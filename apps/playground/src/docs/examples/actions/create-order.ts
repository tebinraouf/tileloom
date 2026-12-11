import { ActionError, defineAction } from '@tileloom/react';
import * as z from 'zod';

export const createOrder = defineAction({
  id: 'create-order',
  name: 'Create order',
  inputSchema: z.object({
    product: z.string().min(1).meta({ title: 'Product' }),
    quantity: z.number().int().min(1).default(1).meta({ title: 'Quantity' }),
  }),
  invalidates: ['order-count', 'order-list'],
  async run(input, { signal, context }) {
    // `context` is the context prop of <Dashboard>. The server must still check
    // that the signed-in user may write to this store.
    const response = await fetch(`/api/stores/${String(context.storeId)}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    });
    if (response.status === 422) {
      // For example { "errors": { "product": "Out of stock" } }
      const body = (await response.json()) as { errors: Record<string, string> };
      throw new ActionError('The order was not placed.', body.errors);
    }
    if (!response.ok) throw new Error(`Orders API answered ${response.status}`);
  },
});
