/** A response outside 200 to 299. `body` is the server's JSON answer when it sent one. */
export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown) {
    super(`The server answered ${status}.`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

// Same origin, so the browser sends the session cookie a real app would use.
export async function api<T>(
  path: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const { json, ...rest } = init;
  const response = await fetch(path, {
    ...rest,
    ...(json !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(json),
    }),
  });
  // Every answer is read to its end, a 204 with no body included. Chrome 153 reports a fetch
  // whose empty body was never read as cancelled (net::ERR_ABORTED), which fails a browser test.
  // JSON.parse only: what the server sends is data.
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw new ApiError(response.status, body);
  return body as T;
}
