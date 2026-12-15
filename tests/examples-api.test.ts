// The examples' `api` helper (examples/vite/src/api.ts and its copies, decision 123). A page
// served by `vite preview` or a static host gets index.html for every /api/ address, a 200, and
// has to report that as an error, not as an empty answer.
import { readFile } from 'node:fs/promises';
import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../examples/vite/src/api';

const COPIES = [
  'examples/vite/src/api.ts',
  'examples/next/client/api.ts',
  'examples/react-router/client/api.ts',
  'examples/tanstack-start/client/api.ts',
];

const PAGE = '<!doctype html><html><body><div id="root"></div></body></html>';

/** Calls `api` with `fetch` answering `response`; resolves to what it settled with. */
async function answer(response: Response) {
  vi.stubGlobal('fetch', () => Promise.resolve(response));
  const settled = await api('/api/dashboard').then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  // A 204's body is null, and `bodyUsed` stays false for a null body however it is read.
  expect(response.bodyUsed || response.body === null).toBe(true);
  return settled;
}

const failure = async (response: Response) => {
  const settled = await answer(response);
  expect(settled).toHaveProperty('error');
  const { error } = settled as { error: unknown };
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the examples' api.ts", () => {
  it('is the same file in every example', async () => {
    const [first, ...others] = await Promise.all(COPIES.map((copy) => readFile(copy, 'utf8')));
    for (const [index, other] of others.entries()) {
      expect(other, `${COPIES[index + 1]} differs from ${COPIES[0]}`).toBe(first);
    }
  });

  it('rejects an HTML page answered with 200', async () => {
    const error = await failure(
      new Response(PAGE, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
    );
    expect(error.status).toBe(200);
    expect(error.body).toBeUndefined();
    expect(error.message).toBe('The server answered 200 with text/html, not JSON.');
  });

  it('rejects an empty 200, and a 200 with no content type', async () => {
    expect((await failure(new Response('', { status: 200 }))).message).toBe(
      'The server answered 200 with nothing, not JSON.',
    );
    const untyped = new Response(new TextEncoder().encode('ok'), { status: 200 });
    expect((await failure(untyped)).message).toBe(
      'The server answered 200 with no content type, not JSON.',
    );
  });

  it('resolves to the JSON of a 2xx', async () => {
    expect(await answer(Response.json({ total: 1 }))).toEqual({ value: { total: 1 } });
    expect(await answer(Response.json({ ok: true }, { status: 201 }))).toEqual({
      value: { ok: true },
    });
    expect(await answer(new Response(null, { status: 204 }))).toEqual({ value: undefined });
  });

  it('rejects a status outside 2xx, with the JSON body when there is one', async () => {
    const refused = await failure(Response.json({ error: 'No' }, { status: 422 }));
    expect(refused.status).toBe(422);
    expect(refused.body).toEqual({ error: 'No' });
    expect(refused.message).toBe('The server answered 422.');
    const gateway = await failure(
      new Response('', { status: 502, headers: { 'Content-Type': 'text/plain' } }),
    );
    expect(gateway.status).toBe(502);
    expect(gateway.body).toBeUndefined();
  });

  it('passes on a fetch that rejects', async () => {
    const refused = new TypeError('fetch failed');
    vi.stubGlobal('fetch', () => Promise.reject(refused));
    await expect(api('/api/session')).rejects.toBe(refused);
  });

  it('rejects every 2xx body that is not JSON and reads it to its end', async () => {
    const notJson = fc.string({ unit: 'binary' }).filter((text) => {
      try {
        JSON.parse(text);
        return false;
      } catch {
        return true;
      }
    });
    // 204 and 205 can't carry a body.
    const status = fc
      .integer({ min: 200, max: 299 })
      .filter((code) => code !== 204 && code !== 205);
    await fc.assert(
      fc.asyncProperty(
        status,
        notJson,
        fc.constantFrom('text/html', 'text/plain'),
        async (code, text, type) => {
          const response = new Response(text, { status: code, headers: { 'Content-Type': type } });
          const error = await failure(response);
          expect(response.bodyUsed).toBe(true);
          expect(error.status).toBe(code);
          expect(error.body).toBeUndefined();
          expect(error.message).toMatch(/^The server answered \d+ with .+, not JSON\.$/);
        },
      ),
    );
  });
});
