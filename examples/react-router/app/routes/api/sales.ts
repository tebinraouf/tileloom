import { BODY_LIMITS, mayPostSale, postSale } from '../../../shared/handlers.ts';
import { currentUser } from '../../../shared/session.ts';
import type { Route } from './+types/sales';
import { notAllowed, respond, withBody } from './http.ts';

const refuse = notAllowed('POST');

// POST /api/stores/:storeId/sales with JSON { product, quantity }
export async function action({ request, params }: Route.ActionArgs) {
  // An action gets PUT, PATCH and DELETE as well.
  if (request.method !== 'POST') return refuse();
  const user = currentUser();
  return respond(
    // Permission first, so someone who may not log a sale learns nothing about the checks after it.
    mayPostSale(user, params.storeId) ??
      (await withBody(request, BODY_LIMITS.sale, (body) => postSale(user, params.storeId, body))),
  );
}

export const loader = refuse;
