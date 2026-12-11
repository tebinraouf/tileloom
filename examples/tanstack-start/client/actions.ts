import { ActionError, defineAction } from '@tileloom/react';
import { logSaleInput } from '../shared/catalog.ts';
import { api, ApiError } from './api.ts';

// Registering an action is not access control. The page only registers what the user may run,
// and the server checks again.

export const logSale = defineAction({
  id: 'log-sale',
  name: 'Log a sale',
  description: "Adds a sale to your store's numbers.",
  inputSchema: logSaleInput,
  invalidates: ['revenue', 'items-per-day', 'top-products'],
  async run({ storeId, product, quantity }, { signal }) {
    try {
      await api(`/api/stores/${encodeURIComponent(storeId)}/sales`, {
        method: 'POST',
        json: { product, quantity },
        signal,
      });
    } catch (error) {
      // The server's own words for a refusal go to the form. Anything else is rethrown, and
      // tileloom shows its generic message.
      const body =
        error instanceof ApiError && (error.status === 422 || error.status === 403)
          ? (error.body as { error?: unknown; fields?: Record<string, string[]> } | undefined)
          : undefined;
      if (typeof body?.error === 'string') throw new ActionError(body.error, body.fields);
      throw error;
    }
  },
});

export const allActions = [logSale];
