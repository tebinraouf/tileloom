// The same in every tileloom example (examples/*/shared). Nothing here is specific to a framework.
import * as z from 'zod';
import {
  categorySchema,
  FIRST_DAY,
  LAST_DAY,
  logSaleInput,
  STORES,
  type StoreId,
} from './catalog.ts';
import { DASHBOARD_LIMIT, readDashboard, writeDashboard } from './dashboard-store.ts';
import { itemsPerDay, logSale, revenue, topProducts } from './sales.ts';
import { permissions, type Session, type User } from './session.ts';

// What each endpoint does, as plain functions: the signed-in user and unchecked input go in, a
// status and a JSON body come out. The framework's routes only move requests and responses.
// Every function decides what this user may do and checks its input before using it.

export interface ApiResult {
  status: number;
  body?: unknown;
}

/** The largest request body each write accepts, in bytes. */
export const BODY_LIMITS = { dashboard: DASHBOARD_LIMIT, sale: 4 * 1024 };

const error = (status: number, message: string, more?: object): ApiResult => ({
  status,
  body: { error: message, ...more },
});

/** The store in the path, if it exists and is this user's. */
function storeFor(user: User, storeId: string): StoreId | ApiResult {
  const store = STORES.find((entry) => entry.id === storeId);
  if (!store) return error(404, "There's no such store.");
  if (store.id !== user.storeId) return error(403, "Your account can't see this store.");
  return store.id;
}

const querySchema = z
  .object({
    category: categorySchema.default('all'),
    from: z.iso.date().default(FIRST_DAY),
    to: z.iso.date().default(LAST_DAY),
    // Query strings are text, so the number is converted before it is checked.
    limit: z.coerce.number().int().min(1).max(6).default(5),
  })
  .refine((query) => query.from <= query.to);

/** Answers a read for one store with `answer`, once the store and the filters are checked. */
function read(
  user: User,
  storeId: string,
  query: unknown,
  answer: (store: StoreId, filters: z.infer<typeof querySchema>) => unknown,
): ApiResult {
  const store = storeFor(user, storeId);
  if (typeof store !== 'string') return store;
  const filters = querySchema.safeParse(query);
  if (!filters.success) return error(400, 'Check the category, dates and limit.');
  return { status: 200, body: answer(store, filters.data) };
}

export function getSession(user: User): ApiResult {
  const storeName = STORES.find((store) => store.id === user.storeId)?.name ?? user.storeId;
  const body: Session = { user: { ...user, storeName }, ...permissions(user) };
  return { status: 200, body };
}

export async function getDashboard(_user: User): Promise<ApiResult> {
  return { status: 200, body: await readDashboard() };
}

/** Whether this user may save the dashboard at all. Routes ask before they read the body. */
export function mayPutDashboard(user: User): ApiResult | undefined {
  if (!permissions(user).canEdit) return error(403, "Your account can't change this dashboard.");
}

export async function putDashboard(user: User, input: unknown): Promise<ApiResult> {
  const refused = mayPutDashboard(user);
  if (refused) return refused;
  const issues = await writeDashboard(input);
  if (issues === 'too large') return error(413, 'The request body is too large.');
  if (issues.length > 0) return error(422, "That isn't a valid dashboard.", { issues });
  return { status: 204 };
}

export function getRevenue(user: User, storeId: string, query: unknown): ApiResult {
  return read(user, storeId, query, revenue);
}

export function getItemsPerDay(user: User, storeId: string, query: unknown): ApiResult {
  return read(user, storeId, query, itemsPerDay);
}

export function getTopProducts(user: User, storeId: string, query: unknown): ApiResult {
  return read(user, storeId, query, (store, filters) => topProducts(store, filters, filters.limit));
}

/** The store a sale is for, if this user may log one there. */
function saleStore(user: User, storeId: string): StoreId | ApiResult {
  const store = storeFor(user, storeId);
  if (typeof store !== 'string') return store;
  if (!permissions(user).actions.includes('log-sale')) {
    return error(403, "Your account can't log sales.");
  }
  return store;
}

/** Whether this user may log a sale for this store. Routes ask before they read the body. */
export function mayPostSale(user: User, storeId: string): ApiResult | undefined {
  const store = saleStore(user, storeId);
  return typeof store === 'string' ? undefined : store;
}

export function postSale(user: User, storeId: string, input: unknown): ApiResult {
  const store = saleStore(user, storeId);
  if (typeof store !== 'string') return store;
  // The store comes from the path and was checked above. A `storeId` in the body is ignored.
  const sale = logSaleInput.pick({ product: true, quantity: true }).safeParse(input);
  if (!sale.success) {
    return error(422, "The sale wasn't logged.", {
      fields: z.flattenError(sale.error).fieldErrors,
    });
  }
  logSale(store, sale.data.product, sale.data.quantity);
  return { status: 201, body: { ok: true } };
}
