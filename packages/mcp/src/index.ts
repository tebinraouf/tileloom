import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { AppSpecError, defineApp, type AnyCatalog, type Route } from '@tileloom/app';
import { appPrompt, describeCatalog } from '@tileloom/app/catalog';
import { loadDashboard } from '@tileloom/core';
import * as z from 'zod';

const text = (value: unknown) => ({
  content: [
    {
      type: 'text' as const,
      text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
    },
  ],
});

/** One line per page: where it is and what it shows. */
function describeRoute(route: Route): string {
  const view = route.view as Record<string, unknown>;
  const list = (value: unknown) => (Array.isArray(value) ? value.join(', ') : '');
  let shows: string;
  if ('list' in view) {
    shows = `a list of ${String(view.list)} with ${list(view.columns)}`;
    if (view.where) shows += `, filtered by ${Object.keys(view.where).join(', ')}`;
    if (view.search) shows += ', searchable';
  } else if ('detail' in view) {
    shows = `one ${String(view.detail)}: ${list(view.fields)}`;
    const related = (view.related as { entity: string }[] | undefined) ?? [];
    if (related.length) shows += `; related ${related.map((item) => item.entity).join(', ')}`;
    if (view.actions) shows += `; actions ${list(view.actions)}`;
  } else if ('form' in view) {
    shows = `a form for ${String(view.form)}: ${list(view.fields)}`;
  } else if ('dashboard' in view) {
    shows = `the dashboard "${String(view.dashboard)}"${view.editable ? ', editable' : ''}`;
  } else {
    shows = `the block "${String(view.block)}"`;
  }
  return `${route.path}  ${route.title}: ${shows}`;
}

function check(catalog: AnyCatalog, spec: unknown) {
  try {
    return { ok: true as const, app: defineApp(catalog, spec as never) };
  } catch (error) {
    if (error instanceof AppSpecError) return { ok: false as const, problems: error.problems };
    // Not even an object of the right shape.
    return {
      ok: false as const,
      problems: [error instanceof Error ? error.message : String(error)],
    };
  }
}

const specInput = z.object({
  spec: z.record(z.string(), z.unknown()).describe('The app spec, as a JSON object.'),
});

export interface TileloomMcpOptions {
  /** The app's catalog: its entities, actions and blocks. */
  catalog: AnyCatalog;
  /** What the server calls itself. Defaults to `tileloom`. */
  name?: string;
}

/**
 * An MCP server for one app (decision 176). Its tools read the catalog, give the prompt for
 * writing a spec, check a spec, list the pages a spec makes, and upgrade a saved dashboard.
 * Nothing it receives is run as code.
 */
export function createTileloomMcpServer({ catalog, name = 'tileloom' }: TileloomMcpOptions) {
  const server = new McpServer({ name, version: '0.10.0' });

  server.registerTool(
    'describe_catalog',
    {
      description:
        'Lists the entities (with their fields), actions and blocks an app spec can name, as JSON.',
      inputSchema: z.object({}),
    },
    async () => text(describeCatalog(catalog)),
  );

  server.registerTool(
    'get_app_prompt',
    {
      description:
        'Returns instructions for writing an app spec for this catalog: the format, the rules and every name.',
      inputSchema: z.object({}),
    },
    async () => text(appPrompt(catalog)),
  );

  server.registerTool(
    'validate_spec',
    {
      description:
        'Checks an app spec against the catalog. Returns every problem, or the pages it makes.',
      inputSchema: specInput,
    },
    async ({ spec }) => {
      const result = check(catalog, spec);
      if (!result.ok) return { ...text({ ok: false, problems: result.problems }), isError: true };
      return text({ ok: true, pages: result.app.routes.map((route) => route.path) });
    },
  );

  server.registerTool(
    'preview_spec',
    {
      description:
        'Describes, page by page, what an app spec shows: each path, its title and its contents, then the navigation and shared state.',
      inputSchema: specInput,
    },
    async ({ spec }) => {
      const result = check(catalog, spec);
      if (!result.ok) return { ...text({ ok: false, problems: result.problems }), isError: true };
      const { app } = result;
      const state = Object.entries(app.state).map(
        ([key, value]) => `${key}: ${value.type}, ${value.scope}${value.url ? ', in the URL' : ''}`,
      );
      return text(
        [
          `# ${app.title}`,
          '',
          ...app.routes.map(describeRoute),
          '',
          `Navigation: ${app.nav.map((item) => item.title).join(', ') || 'none'}`,
          `Shared state: ${state.join('; ') || 'none'}`,
        ].join('\n'),
      );
    },
  );

  server.registerTool(
    'migrate_dashboard',
    {
      description:
        'Upgrades a saved dashboard to the current version and checks it. Returns the dashboard, or what is wrong.',
      inputSchema: z.object({
        dashboard: z.record(z.string(), z.unknown()).describe('A saved dashboard, as JSON.'),
      }),
    },
    async ({ dashboard }) => {
      const result = loadDashboard(dashboard);
      if (!result.ok) return { ...text({ ok: false, errors: result.errors }), isError: true };
      return text({ ok: true, dashboard: result.dashboard, warnings: result.warnings });
    },
  );

  server.registerPrompt(
    'write_app_spec',
    { description: 'Write or change an app spec for this catalog.' },
    async () => ({
      messages: [
        { role: 'user' as const, content: { type: 'text' as const, text: appPrompt(catalog) } },
      ],
    }),
  );

  return server;
}

/** Runs the server over stdio, for an MCP client that starts it as a command. */
export async function serveStdio(options: TileloomMcpOptions): Promise<void> {
  await createTileloomMcpServer(options).connect(new StdioServerTransport());
}
