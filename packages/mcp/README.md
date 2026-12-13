# @tileloom/mcp

An MCP server for an app built with [`@tileloom/app`](../app). A model connected to it can read
what the app's spec may name, get instructions for writing one, check a spec it wrote, see the
pages it makes, and upgrade a saved dashboard. It never runs what it receives.

Not on npm yet.

## Running it

The server needs your app's catalog, so you start it from a small script in your project:

```ts
// mcp.ts
import { serveStdio } from '@tileloom/mcp';
import { catalog } from './src/entities';

await serveStdio({ catalog });
```

Then point your MCP client at it, for example in `.mcp.json`:

```json
{ "mcpServers": { "tileloom": { "command": "npx", "args": ["tsx", "mcp.ts"] } } }
```

Importing the catalog must not start your app's server or open connections: keep entity
definitions in a file that only defines them. `createTileloomMcpServer({ catalog })` returns the
server without connecting it, for another transport.

## Tools

| Tool                | Input       | Returns                                                                     |
| ------------------- | ----------- | --------------------------------------------------------------------------- |
| `describe_catalog`  |             | Every entity with its fields, every action, and each block's props, as JSON |
| `get_app_prompt`    |             | Instructions for writing a spec: the format, the rules, every name          |
| `validate_spec`     | `spec`      | The pages the spec makes, or every problem with it                          |
| `preview_spec`      | `spec`      | Each page's path, title and contents, then the navigation and shared state  |
| `migrate_dashboard` | `dashboard` | The dashboard upgraded to the current version, or what is wrong with it     |

The prompt `write_app_spec` holds the same text as `get_app_prompt`, for clients that list
prompts. A spec that fails comes back as a tool error with the list of problems, so the model
can fix them and call `validate_spec` again.
