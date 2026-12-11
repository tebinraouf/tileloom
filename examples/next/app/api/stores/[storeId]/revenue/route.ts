import type { NextRequest } from 'next/server';
import { respond } from '@/app/api/http.ts';
import { getRevenue } from '@/shared/handlers.ts';
import { currentUser } from '@/shared/session.ts';

// GET /api/stores/:storeId/revenue?category=&from=&to=
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ storeId: string }> },
) {
  const { storeId } = await params;
  // The store in the address and the filters are checked in shared/handlers.ts, for this user.
  return respond(
    getRevenue(currentUser(), storeId, Object.fromEntries(request.nextUrl.searchParams)),
  );
}
