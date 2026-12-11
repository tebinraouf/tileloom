import { createFileRoute } from '@tanstack/react-router';
import { getRevenue } from '../../../../../shared/handlers.ts';
import { currentUser } from '../../../../../shared/session.ts';
import { notAllowed, respond } from '../../-http.ts';

// GET /api/stores/:storeId/revenue?category=&from=&to=
export const Route = createFileRoute('/api/stores/$storeId/revenue')({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        // The store in the address and the filters are checked in shared/handlers.ts, for this user.
        respond(
          getRevenue(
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
