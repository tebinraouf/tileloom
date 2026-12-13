import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { defineCatalog, defineEntity } from '@tileloom/app';
import { createDashboard } from '@tileloom/core';
import { afterEach, describe, expect, it } from 'vitest';
import * as z from 'zod';
import { createTileloomMcpServer } from '.';

const source = { list: async () => ({ rows: [], total: 0 }), get: async () => null };
const catalog = defineCatalog({
  entities: {
    user: defineEntity({
      name: 'User',
      plural: 'Users',
      fields: z.object({ id: z.string(), name: z.string() }),
      title: 'name',
      source,
    }),
    deal: defineEntity({
      name: 'Deal',
      plural: 'Deals',
      fields: z.object({
        id: z.string(),
        name: z.string(),
        ownerId: z.string().meta({ ref: 'user' }),
      }),
      title: 'name',
      source,
    }),
  },
});

const spec = {
  title: 'Sales',
  state: { owner: { type: 'record', entity: 'user', label: 'Owner', scope: 'app', url: true } },
  resources: {
    deals: {
      entity: 'deal',
      list: { columns: ['name', 'ownerId'], where: { ownerId: { $state: 'owner' } }, search: true },
      detail: { fields: ['name'], related: [] },
    },
  },
  pages: { home: { path: '/', title: 'Home', view: { dashboard: 'home', editable: true } } },
  nav: ['home', 'deals'],
};

let client: Client;

async function connect() {
  // Both ends from one package: each package keeps its own copy of the transport's state.
  const [clientEnd, serverEnd] = InMemoryTransport.createLinkedPair();
  await createTileloomMcpServer({ catalog }).connect(serverEnd);
  client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(clientEnd);
}

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const [first] = result.content as { type: string; text: string }[];
  return { isError: !!result.isError, text: first!.text };
}

afterEach(() => client?.close());

describe('the tileloom MCP server', () => {
  it('lists its tools and its prompt', async () => {
    await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      'describe_catalog',
      'get_app_prompt',
      'validate_spec',
      'preview_spec',
      'migrate_dashboard',
    ]);
    const prompt = await client.getPrompt({ name: 'write_app_spec' });
    expect(JSON.stringify(prompt.messages)).toContain('# Entities');
  });

  it('describes the catalog and gives the prompt', async () => {
    await connect();
    const described = JSON.parse((await call('describe_catalog')).text);
    expect(described.entities.map((entity: { name: string }) => entity.name)).toEqual([
      'user',
      'deal',
    ]);
    expect((await call('get_app_prompt')).text).toContain('- `deal`: Deals.');
  });

  it('validates a spec, listing every problem in one that is wrong', async () => {
    await connect();
    expect(JSON.parse((await call('validate_spec', { spec })).text)).toEqual({
      ok: true,
      pages: ['/deals', '/deals/:id', '/'],
    });
    const wrong = {
      ...spec,
      nav: ['nowhere'],
      state: { owner: { ...spec.state.owner, entity: 'team' } },
    };
    const result = await call('validate_spec', { spec: wrong });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.text).problems).toEqual([
      'state.owner: no entity named "team".',
      'nav: no page or resource named "nowhere".',
    ]);
    const broken = await call('validate_spec', { spec: { title: 'x' } });
    expect(broken.isError).toBe(true);
  });

  it('previews the pages a spec makes', async () => {
    await connect();
    expect((await call('preview_spec', { spec })).text).toBe(
      [
        '# Sales',
        '',
        '/deals  Deals: a list of deal with name, ownerId, filtered by ownerId, searchable',
        '/deals/:id  Deal: one deal: name',
        '/  Home: the dashboard "home", editable',
        '',
        'Navigation: Home, Deals',
        'Shared state: owner: record, app, in the URL',
      ].join('\n'),
    );
    expect((await call('preview_spec', { spec: { ...spec, nav: ['x'] } })).isError).toBe(true);
  });

  it('upgrades a saved dashboard, or says what is wrong with it', async () => {
    await connect();
    const good = JSON.parse(
      (await call('migrate_dashboard', { dashboard: createDashboard('Q4') })).text,
    );
    expect(good).toMatchObject({ ok: true, dashboard: { title: 'Q4' } });
    const bad = await call('migrate_dashboard', { dashboard: { title: 3 } });
    expect(bad.isError).toBe(true);
  });
});
