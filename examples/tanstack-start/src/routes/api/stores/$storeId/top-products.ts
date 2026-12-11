import { createFileRoute } from '@tanstack/react-router';
import { getTopProducts } from '../../../../../shared/handlers.ts';
import { currentUser } from '../../../../../shared/session.ts';
import { notAllowed, respond } from '../../-http.ts';

// GET /api/stores/:storeId/top-products?category=&from=&to=&limit=
export const Route = createFileRoute('/api/stores/$storeId/top-products')({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        // The store in the address and the filters are checked in shared/handlers.ts, for this user.
        respond(
          getTopProducts(
            currentUser(),
            params.storeId,
            Object.fromEntries(new URL(request.url).searchParams),
          ),
        ),
      // Without this, TanStack Start answers another method by rendering the page.
      ANY: notAllowed('GET'),
    },
  },
});
