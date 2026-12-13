// @vitest-environment node
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DashboardConflictError, httpAdapter } from '.';

// A minimal server that keeps the REST contract httpAdapter documents, ETags included.
const saved = new Map<string, { body: string; version: number }>();
let server: Server;
let base = '';

beforeAll(async () => {
  server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const id = decodeURIComponent(request.url!.split('/')[2] ?? '');
    const current = saved.get(id);
    const tag = current && `"${current.version}"`;
    if (request.method === 'GET' && current) {
      response.writeHead(200, { ETag: tag }).end(current.body);
    } else if (request.method === 'PUT') {
      const match = request.headers['if-match'];
      if (match && match !== tag) return void response.writeHead(412).end();
      const next = { body, version: (current?.version ?? 0) + 1 };
      saved.set(id, next);
      response.writeHead(200, { ETag: `"${next.version}"` }).end();
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/dashboards`;
});
afterAll(() => new Promise<void>((done) => server.close(() => done())));

describe('httpAdapter against a real server', () => {
  it('round-trips a dashboard with ETags and refuses a stale save', async () => {
    const storage = httpAdapter(base);
    expect(await storage.load('sales q4', {})).toBeNull();
    const first = await storage.save('sales q4', { title: 'Sales' }, {});
    expect(first).toEqual({ revision: '"1"' });
    expect(await storage.load('sales q4', {})).toEqual({
      dashboard: { title: 'Sales' },
      revision: '"1"',
    });
    await storage.save('sales q4', { title: 'Two' }, { revision: '"1"' });
    await expect(storage.save('sales q4', { title: 'Three' }, { revision: '"1"' })).rejects.toThrow(
      DashboardConflictError,
    );
    expect((await storage.load('sales q4', {}))!.dashboard).toEqual({ title: 'Two' });
  });
});
