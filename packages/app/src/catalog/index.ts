import * as z from 'zod';
import { fieldInfo, type FieldInfo } from '../fields';
import type { AnyCatalog } from '../spec';

export interface CatalogDescription {
  entities: {
    name: string;
    label: string;
    plural: string;
    title: string;
    search: string[];
    /** What the source supports: a form needs `create` or `update`. */
    can: ('create' | 'update' | 'remove')[];
    fields: FieldInfo[];
  }[];
  actions: {
    name: string;
    label: string;
    description: string;
    entity: string;
    changes: string[];
  }[];
  blocks: { name: string; description: string; props: unknown }[];
}

/**
 * Everything a spec can name, as JSON (decision 176): each entity with its fields, each action
 * and each block with its props' JSON Schema. For a model writing a spec, an editor, or a check.
 */
export function describeCatalog(catalog: AnyCatalog): CatalogDescription {
  const nameOf = (entity: unknown) =>
    Object.keys(catalog.entities).find((name) => catalog.entities[name] === entity) ?? '?';
  return {
    entities: Object.entries(catalog.entities).map(([name, entity]) => ({
      name,
      label: entity.name,
      plural: entity.plural,
      title: entity.title,
      search: [...(entity.search ?? [])],
      can: (['create', 'update', 'remove'] as const).filter(
        (operation) => !!entity.source[operation],
      ),
      fields: Object.keys(entity.fields.shape).map((field) => fieldInfo(entity.fields, field)),
    })),
    actions: Object.entries(catalog.actions ?? {}).map(([name, action]) => ({
      name,
      label: action.label,
      description: action.description,
      entity: nameOf(action.entity),
      changes: (action.changes ?? []).map(nameOf),
    })),
    blocks: Object.entries(catalog.blocks ?? {}).map(([name, block]) => ({
      name,
      description: block.description,
      props: z.toJSONSchema(block.props, { unrepresentable: 'any' }),
    })),
  };
}

function fieldLine(field: FieldInfo): string {
  const kind =
    field.kind === 'choice'
      ? `one of ${field.options!.map((option) => `"${option}"`).join(', ')}`
      : field.kind === 'ref'
        ? `the id of a ${field.ref}`
        : field.kind;
  return `  - \`${field.name}\` (${field.label}): ${kind}${field.required ? '' : ', optional'}`;
}

/**
 * Instructions for a model that writes or changes an app spec for this catalog: the format, the
 * rules `defineApp` checks, and every name it may use. Send it as the system prompt, and pass
 * what the model returns to `defineApp`, which says exactly what is wrong if anything is.
 */
export function appPrompt(catalog: AnyCatalog): string {
  const described = describeCatalog(catalog);
  const entities = described.entities
    .map((entity) =>
      [
        `- \`${entity.name}\`: ${entity.plural}. Title field \`${entity.title}\`.` +
          (entity.search.length
            ? ` Searchable by ${entity.search.map((f) => `\`${f}\``).join(', ')}.`
            : '') +
          (entity.can.length ? ` Can ${entity.can.join(', ')}.` : ' Read only.'),
        ...entity.fields.map(fieldLine),
      ].join('\n'),
    )
    .join('\n');
  const actions = described.actions.length
    ? described.actions
        .map((action) => `- \`${action.name}\` on \`${action.entity}\`: ${action.description}`)
        .join('\n')
    : 'None.';
  const blocks = described.blocks.length
    ? described.blocks
        .map(
          (block) =>
            `- \`${block.name}\`: ${block.description} Props, as JSON Schema: ${JSON.stringify(block.props)}`,
        )
        .join('\n')
    : 'None.';
  return `You write app specs for tileloom. A spec is one JSON object that describes a whole data app:
its shared state, its pages, and its navigation. It only names the entities, actions and blocks
listed below; it never holds code.

# The format

{
  "title": "The app's name",
  "state": {
    "<name>": { "type": "text" | "number" | "select" | "dateRange" | "record", "label": "…",
                "scope": "app" | "page", "url": true | false,
                "options": [{ "value": "…", "label": "…" }],   // select only
                "entity": "<entity>",                            // record only
                "default": … }
  },
  "resources": {
    "<name>": {
      "entity": "<entity>",
      "path": "/optional-path",
      "list": { "columns": ["<field>", …], "where": { "<field>": <value or binding> },
                "sort": ["<field>" or "-<field>"], "search": true, "pageSize": 25 },
      "detail": { "fields": ["<field>", …],
                  "related": [{ "entity": "<entity>", "by": "<its field holding this id>",
                                "columns": ["<field>", …], "sort": ["-<field>"] }],
                  "actions": ["<action on this entity>"] },
      "form": { "fields": ["<field>", …] }
    }
  },
  "pages": {
    "<name>": { "path": "/path/:param", "title": "…", "view": <a view> }
  },
  "nav": ["<page or resource name>", …]
}

A view is one of: { "list": "<entity>", "columns": … } with the list options above;
{ "detail": "<entity>", "fields": … }; { "form": "<entity>", "fields": … };
{ "dashboard": "<saved dashboard name>", "editable": true, "filtersInUrl": true }; or
{ "block": "<block>", "props": { … } }.

# Rules

- A resource gives an entity a list page, a detail page, and with "form" new and edit pages.
  Prefer resources; use "pages" for dashboards, blocks and anything a resource can't show.
- Use only the entity, field, action and block names below. Every field you list must belong
  to the entity it is listed under.
- Add "form" only to an entity that can create or update.
- A filter reads shared state with { "$state": "<state name>" }, the signed-in user's values
  with { "$ctx": "<key>" }, and a path parameter with { "$param": "<name>" }. An empty value
  leaves the field unfiltered.
- "scope": "app" keeps a value across pages; "page" resets it on each visit. "url": true puts
  it in the address, so a link reopens the view. Never put private values in the URL.
- A record state's default can be { "$ctx": "userId" }, to start on the signed-in user.
- Paths start with "/" and are unique. "nav" names pages or resources, in order.
- Reply with the JSON object only.

# Entities

${entities}

# Actions

${actions}

# Blocks

${blocks}
`;
}
