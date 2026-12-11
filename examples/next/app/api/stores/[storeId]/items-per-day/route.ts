import type { NextRequest } from 'next/server';
import { respond } from '@/app/api/http.ts';
import { getItemsPerDay } from '@/shared/handlers.ts';
import { currentUser } from '@/shared/session.ts';

// GET /api/stores/:storeId/items-per-day?category=&from=&to=
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ storeId: string }> },
) {
  const { storeId } = await params;
  // The store in the address and the filters are checked in shared/handlers.ts, for this user.
  return respond(
    getItemsPerDay(currentUser(), storeId, Object.fromEntries(request.nextUrl.searchParams)),
  );
}
