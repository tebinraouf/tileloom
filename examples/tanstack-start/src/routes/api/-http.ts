import type { ApiResult } from '../../../shared/handlers.ts';

// Not a route: TanStack Router skips files whose name starts with `-`. The server routes are
// transport only. Each turns a request into a call to shared/handlers.ts and hands the result to
// respond().

/** The response for what a handler in shared/handlers.ts returned. */
export function respond(result: ApiResult): Response {
  const init = {
    status: result.status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  };
  return result.body === undefined ? new Response(null, init) : Response.json(result.body, init);
}

const error = (status: number, message: string): ApiResult => ({
  status,
  body: { error: message },
});

/** The handler for every method a route doesn't answer: 405, with the ones it does in `Allow`. */
export const notAllowed = (allow: string) => (): Response => {
  const response = respond(error(405, 'Method not allowed.'));
  response.headers.set('Allow', allow);
  return response;
};

/** Reads a JSON body of at most `limit` bytes and hands it to `next`. */
export async function withBody(
  request: Request,
  limit: number,
  next: (body: unknown) => ApiResult | Promise<ApiResult>,
): Promise<ApiResult> {
  // Refusing other content types means a plain HTML form on another site can't post here. An
  // app with cookie sessions also needs CSRF protection.
  const type = (request.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') {
    return error(415, 'Send JSON with Content-Type: application/json.');
  }
  const tooLarge = error(413, 'The request body is too large.');
  if (Number(request.headers.get('content-length')) > limit) return tooLarge;
  // The body is read piece by piece and never past the limit. `request.json()` would read all
  // of a body that didn't say its length.
  const chunks: Uint8Array[] = [];
  if (request.body) {
    const reader = request.body.getReader();
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        return tooLarge;
      }
      chunks.push(value);
    }
  }
  let body: unknown;
  try {
    // JSON.parse only: a request body is data.
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return error(400, "The request body isn't valid JSON.");
  }
  return next(body);
}
