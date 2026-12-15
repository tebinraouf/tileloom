/**
 * A response the page can't use: a status outside 200 to 299, or a 2xx answer that isn't JSON.
 * `body` is the server's JSON answer when it sent one.
 */
export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown, message = `The server answered ${status}.`) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

/** The text as JSON, or undefined when it isn't JSON. */
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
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
  const text = await response.text();
  const { status } = response;
  // JSON.parse only: what the server sends is data.
  if (!response.ok) throw new ApiError(status, parse(text));
  if (status === 204) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    // `vite preview` and static hosts answer unknown paths with index.html, so a 2xx that isn't
    // JSON is an error.
    const type = response.headers.get('Content-Type')?.split(';')[0]?.trim();
    const what = text === '' ? 'nothing' : type || 'no content type';
    throw new ApiError(status, undefined, `The server answered ${status} with ${what}, not JSON.`);
  }
}
