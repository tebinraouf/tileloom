import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardConflictError, httpAdapter, localStorageAdapter } from '.';

describe('localStorageAdapter', () => {
  beforeEach(() => localStorage.clear());

  it('saves, loads, lists, renames and removes', async () => {
    const storage = localStorageAdapter();
    expect(await storage.load('a', {})).toBeNull();
    const { revision } = await storage.save('a', { title: 'Sales' }, {});
    expect(await storage.load('a', {})).toEqual({ dashboard: { title: 'Sales' }, revision });
    const created = await storage.create!({ title: 'New' }, {});
    expect((await storage.list!({})).map((item) => item.title).sort()).toEqual(['New', 'Sales']);
    await storage.rename!('a', 'Revenue', {});
    expect((await storage.load('a', {}))!.dashboard).toEqual({ title: 'Revenue' });
    await storage.remove!(created.id, {});
    expect(await storage.list!({})).toEqual([{ id: 'a', title: 'Revenue' }]);
  });

  it('refuses a save from a stale revision', async () => {
    const storage = localStorageAdapter();
    const first = await storage.save('a', { title: 'One' }, {});
    await storage.save('a', { title: 'Two' }, { revision: first.revision });
    await expect(
      storage.save('a', { title: 'Three' }, { revision: first.revision }),
    ).rejects.toThrow(DashboardConflictError);
    // Without a revision, last save wins.
    await expect(storage.save('a', { title: 'Four' }, {})).resolves.toBeDefined();
  });

  it('reads unparseable JSON as an unreadable dashboard, not an error', async () => {
    localStorage.setItem('tileloom:dashboard:bad', '{nope');
    expect(await localStorageAdapter().load('bad', {})).toEqual({ dashboard: null, revision: '0' });
  });
});

describe('httpAdapter', () => {
  const calls: [string, RequestInit][] = [];
  const answer = (status: number, body?: unknown, etag?: string) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: etag ? { ETag: etag } : {},
    });
  let next: Response;
  beforeEach(() => {
    calls.length = 0;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return next;
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('loads with the ETag as the revision, and 404 as nothing saved', async () => {
    const storage = httpAdapter('/api/dashboards', { headers: { 'X-Token': 't' } });
    next = answer(200, { title: 'Sales' }, '"v1"');
    expect(await storage.load('a b', {})).toEqual({
      dashboard: { title: 'Sales' },
      revision: '"v1"',
    });
    expect(calls[0]![0]).toBe('/api/dashboards/a%20b');
    expect(calls[0]![1].headers).toEqual({ 'X-Token': 't' });
    next = answer(404);
    expect(await storage.load('a', {})).toBeNull();
  });

  it('saves with If-Match and turns 409 and 412 into a conflict', async () => {
    const storage = httpAdapter('/d');
    next = answer(200, undefined, '"v2"');
    expect(await storage.save('a', { title: 'x' }, { revision: '"v1"' })).toEqual({
      revision: '"v2"',
    });
    expect(calls[0]![1]).toMatchObject({
      method: 'PUT',
      body: '{"title":"x"}',
      headers: { 'Content-Type': 'application/json', 'If-Match': '"v1"' },
    });
    for (const status of [409, 412]) {
      next = answer(status);
      await expect(storage.save('a', {}, { revision: '"v1"' })).rejects.toThrow(
        DashboardConflictError,
      );
    }
    next = answer(500);
    await expect(storage.save('a', {}, {})).rejects.toThrow('answered 500');
  });

  it('lists, creates, renames and removes', async () => {
    const storage = httpAdapter('/d');
    next = answer(200, [{ id: 'a', title: 'A' }]);
    expect(await storage.list!({})).toEqual([{ id: 'a', title: 'A' }]);
    next = answer(201, { id: 'b', title: 'B' });
    expect(await storage.create!({ title: 'B' }, {})).toEqual({ id: 'b', title: 'B' });
    next = answer(204);
    await storage.rename!('b', 'C', {});
    next = answer(204);
    await storage.remove!('b', {});
    expect(calls.map(([url, init]) => `${init.method ?? 'GET'} ${url}`)).toEqual([
      'GET /d',
      'POST /d',
      'PATCH /d/b',
      'DELETE /d/b',
    ]);
  });
});
