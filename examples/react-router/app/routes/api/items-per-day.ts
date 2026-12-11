import { getItemsPerDay } from '../../../shared/handlers.ts';
import { currentUser } from '../../../shared/session.ts';
import type { Route } from './+types/items-per-day';
import { notAllowed, respond } from './http.ts';

// GET /api/stores/:storeId/items-per-day?category=&from=&to=
// A resource route: a loader and no component, so React Router sends what the loader returns.
export function loader({ request, params }: Route.LoaderArgs) {
  // The store in the address and the filters are checked in shared/handlers.ts, for this user.
  return respond(
    getItemsPerDay(
      currentUser(),
      params.storeId,
      Object.fromEntries(new URL(request.url).searchParams),
    ),
  );
}

// An action answers every method but GET.
export const action = notAllowed('GET');
