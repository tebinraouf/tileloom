import { respond, withBody } from '@/app/api/http.ts';
import { BODY_LIMITS, mayPostSale, postSale } from '@/shared/handlers.ts';
import { currentUser } from '@/shared/session.ts';

// POST /api/stores/:storeId/sales with JSON { product, quantity }
export async function POST(request: Request, { params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const user = currentUser();
  return respond(
    // Permission first, so someone who may not log a sale learns nothing about the checks after it.
    mayPostSale(user, storeId) ??
      (await withBody(request, BODY_LIMITS.sale, (body) => postSale(user, storeId, body))),
  );
}
