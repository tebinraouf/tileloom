import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  BODY_LIMITS,
  getDashboard,
  getItemsPerDay,
  getRevenue,
  getSession,
  getTopProducts,
  mayPostSale,
  mayPutDashboard,
  postSale,
  putDashboard,
  type ApiResult,
} from '../shared/handlers.ts';
import { currentUser, type User } from '../shared/session.ts';

// Transport only: this file turns a request into a call to shared/handlers.ts and the result
// into a response. What a user may do and what input is accepted is decided there.

type Handler = (user: User, url: URL, req: IncomingMessage) => ApiResult | Promise<ApiResult>;

const query = (url: URL) => Object.fromEntries(url.searchParams);

/** The handlers for a path under /api/, by method, or nothing when there is no such path. */
function route(segments: string[]): Map<string, Handler> | undefined {
  const [first, storeId, resource] = segments;
  if (segments.length === 1 && first === 'session') {
    return new Map([['GET', (user) => getSession(user)]]);
  }
  if (segments.length === 1 && first === 'dashboard') {
    return new Map<string, Handler>([
      ['GET', (user) => getDashboard(user)],
      [
        'PUT',
        async (user, _url, req) =>
          // Permission first, so someone who may not save learns nothing about the checks after it.
          mayPutDashboard(user) ??
          withBody(req, BODY_LIMITS.dashboard, (body) => putDashboard(user, body)),
      ],
    ]);
  }
  if (segments.length !== 3 || first !== 'stores' || storeId === undefined) return undefined;
  switch (resource) {
    case 'revenue':
      return new Map([['GET', (user, url) => getRevenue(user, storeId, query(url))]]);
    case 'items-per-day':
      return new Map([['GET', (user, url) => getItemsPerDay(user, storeId, query(url))]]);
    case 'top-products':
      return new Map([['GET', (user, url) => getTopProducts(user, storeId, query(url))]]);
    case 'sales':
      return new Map<string, Handler>([
        [
          'POST',
          async (user, _url, req) =>
            mayPostSale(user, storeId) ??
            withBody(req, BODY_LIMITS.sale, (body) => postSale(user, storeId, body)),
        ],
      ]);
    default:
      return undefined;
  }
}

const error = (status: number, message: string): ApiResult => ({
  status,
  body: { error: message },
});

/** Reads a JSON body of at most `limit` bytes and hands it to `next`. */
async function withBody(
  req: IncomingMessage,
  limit: number,
  next: (body: unknown) => ApiResult | Promise<ApiResult>,
): Promise<ApiResult> {
  // Refusing other content types means a plain HTML form on another site can't post here. An
  // app with cookie sessions also needs CSRF protection.
  const type = (req.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') {
    return error(415, 'Send JSON with Content-Type: application/json.');
  }
  const tooLarge = error(413, 'The request body is too large.');
  if (Number(req.headers['content-length']) > limit) return tooLarge;
  const text = await new Promise<string | undefined>((resolve) => {
    let chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= limit) return void chunks.push(chunk);
      // Past the limit: stop keeping the body. The rest is thrown away as it arrives.
      chunks = [];
      resolve(undefined);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    // The client went away mid-body. Nobody is left to answer, and it isn't a server error.
    req.on('error', () => resolve(''));
  });
  if (text === undefined) return tooLarge;
  let body: unknown;
  try {
    // JSON.parse only: a request body is data.
    body = JSON.parse(text);
  } catch {
    return error(400, "The request body isn't valid JSON.");
  }
  return next(body);
}

async function answer(req: IncomingMessage, url: URL): Promise<ApiResult & { allow?: string }> {
  let segments: string[];
  try {
    segments = url.pathname.split('/').slice(2).map(decodeURIComponent);
  } catch {
    return error(400, "The address isn't valid.");
  }
  const methods = route(segments);
  if (!methods) return error(404, 'Not found.');
  const handler = methods.get(req.method ?? '');
  if (!handler) {
    return { ...error(405, 'Method not allowed.'), allow: [...methods.keys()].join(', ') };
  }
  return handler(currentUser(), url, req);
}

/**
 * Answers requests under /api/ and passes everything else to `next`. The signature is the one
 * Vite's dev server (connect) expects, and `server/main.ts` calls it the same way.
 */
export async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  next?: () => void,
): Promise<void> {
  let url: URL | undefined;
  try {
    url = new URL(req.url ?? '/', 'http://localhost');
  } catch {
    // Not an address at all. It is answered below as a bad request.
  }
  if (url && !url.pathname.startsWith('/api/')) {
    next?.();
    return;
  }
  let result: ApiResult & { allow?: string };
  try {
    result = url ? await answer(req, url) : error(400, "The address isn't valid.");
  } catch (cause) {
    // The details stay in the server's log. The browser gets a fixed sentence.
    console.error(cause);
    result = error(500, 'Something went wrong on the server.');
  }
  // Whatever is left of a request body is thrown away, so the connection can be used again.
  req.resume();
  res.writeHead(result.status, {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Type': 'application/json; charset=utf-8',
    ...(result.allow && { Allow: result.allow }),
    // A too-large body that never said its length might never end, so the connection is closed.
    ...(result.status === 413 &&
      req.headers['content-length'] === undefined && { Connection: 'close' }),
  });
  res.end(result.body === undefined ? undefined : JSON.stringify(result.body));
}
