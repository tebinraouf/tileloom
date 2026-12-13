import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import { defineApp } from '../app';
import { defineAction, defineEntity } from '../entity';
import { defineCatalog } from '../spec';
import { appPrompt, describeCatalog } from '.';

const source = { list: async () => ({ rows: [], total: 0 }), get: async () => null };
const user = defineEntity({
  name: 'User',
  plural: 'Users',
  fields: z.object({ id: z.string(), name: z.string() }),
  title: 'name',
  source,
});
const deal = defineEntity({
  name: 'Deal',
  plural: 'Deals',
  fields: z.object({
    id: z.string(),
    name: z.string(),
    ownerId: z.string().meta({ ref: 'user' }),
    stage: z.enum(['Open', 'Won']),
    note: z.string().optional(),
  }),
  title: 'name',
  search: ['name'],
  source: { ...source, update: async () => ({}) as never },
});
const catalog = defineCatalog({
  entities: { user, deal },
  actions: {
    win: defineAction(deal, {
      label: 'Win',
      description: 'Marks the deal won.',
      changes: [user],
      run: async () => {},
    }),
  },
  blocks: { board: { description: 'A Kanban board.', props: z.object({ column: z.string() }) } },
});

describe('describeCatalog', () => {
  it('lists entities with their fields and abilities, actions and blocks', () => {
    const described = describeCatalog(catalog);
    expect(described.entities.map((entity) => [entity.name, entity.can])).toEqual([
      ['user', []],
      ['deal', ['update']],
    ]);
    expect(described.entities[1]!.fields.slice(2)).toEqual([
      expect.objectContaining({ name: 'ownerId', kind: 'ref', ref: 'user', label: 'Owner' }),
      expect.objectContaining({ name: 'stage', kind: 'choice', options: ['Open', 'Won'] }),
      expect.objectContaining({ name: 'note', required: false }),
    ]);
    expect(described.actions).toEqual([
      {
        name: 'win',
        label: 'Win',
        description: 'Marks the deal won.',
        entity: 'deal',
        changes: ['user'],
      },
    ]);
    expect(described.blocks[0]).toMatchObject({
      name: 'board',
      props: { type: 'object', properties: { column: { type: 'string' } } },
    });
    // It's JSON: it survives a round trip unchanged.
    expect(JSON.parse(JSON.stringify(described))).toEqual(described);
  });
});

describe('appPrompt', () => {
  it('names every entity, field, action and block, and the rules defineApp checks', () => {
    const prompt = appPrompt(catalog);
    expect(prompt).toContain(
      '- `deal`: Deals. Title field `name`. Searchable by `name`. Can update.',
    );
    expect(prompt).toContain('- `user`: Users. Title field `name`. Read only.');
    expect(prompt).toContain('  - `stage` (Stage): one of "Open", "Won"');
    expect(prompt).toContain('  - `ownerId` (Owner): the id of a user');
    expect(prompt).toContain('  - `note` (Note): text, optional');
    expect(prompt).toContain('- `win` on `deal`: Marks the deal won.');
    expect(prompt).toContain('- `board`: A Kanban board. Props, as JSON Schema: {');
    expect(prompt).toContain('Reply with the JSON object only.');
  });

  it('says None when there are no actions or blocks', () => {
    const prompt = appPrompt(defineCatalog({ entities: { user } }));
    expect(prompt).toMatch(/# Actions\n\nNone\.\n\n# Blocks\n\nNone\./);
  });

  it('describes a format that defineApp accepts', () => {
    // A spec written the way the prompt describes, as a model would return it.
    const spec = JSON.parse(`{
      "title": "Sales",
      "state": { "owner": { "type": "record", "entity": "user", "label": "Owner", "scope": "app", "url": true } },
      "resources": { "deals": { "entity": "deal",
        "list": { "columns": ["name", "stage"], "where": { "ownerId": { "$state": "owner" } }, "search": true },
        "detail": { "fields": ["name", "stage"], "actions": ["win"] },
        "form": { "fields": ["name", "stage"] } } },
      "pages": { "board": { "path": "/", "title": "Board", "view": { "block": "board", "props": { "column": "stage" } } } },
      "nav": ["board", "deals"]
    }`);
    expect(defineApp(catalog, spec).routes).toHaveLength(5);
  });
});
