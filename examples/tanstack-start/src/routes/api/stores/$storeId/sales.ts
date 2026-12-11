import { createFileRoute } from '@tanstack/react-router';
import { BODY_LIMITS, mayPostSale, postSale } from '../../../../../shared/handlers.ts';
import { currentUser } from '../../../../../shared/session.ts';
import { notAllowed, respond, withBody } from '../../-http.ts';

// POST /api/stores/:storeId/sales with JSON { product, quantity }
export const Route = createFileRoute('/api/stores/$storeId/sales')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const user = currentUser();
        return respond(
          // Permission first, so someone who may not log a sale learns nothing about the checks after it.
          mayPostSale(user, params.storeId) ??
            (await withBody(request, BODY_LIMITS.sale, (body) =>
              postSale(user, params.storeId, body),
            )),
        );
      },
      // Without this, TanStack Start answers another method by rendering the page.
      ANY: notAllowed('POST'),
    },
  },
});
