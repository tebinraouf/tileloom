import { runAction } from '@tileloom/react';
import { createOrder } from './create-order';

// `values` can be anything, for example what your own form collected.
// runAction never rejects, so there is no try/catch.
export async function placeOrder(values: unknown, storeId: string): Promise<string> {
  const outcome = await runAction({ action: createOrder, input: values, context: { storeId } });
  switch (outcome.status) {
    case 'success':
      // outcome.data is what run returned. outcome.invalidates is ['order-count', 'order-list'].
      return 'Order placed.';
    case 'invalid': // The schema refused the input. run was not called.
    case 'rejected': // run threw an ActionError.
      return [...outcome.formErrors, ...Object.values(outcome.fieldErrors).flat()].join(' ');
    case 'error': // run threw anything else. Log outcome.error; don't show it.
      return 'Something went wrong. Try again.';
    case 'aborted':
      return '';
  }
}
