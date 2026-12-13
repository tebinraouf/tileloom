/** What `load` returns: the saved JSON, read as data, and its revision if the store keeps one. */
export interface StoredDashboard {
  dashboard: unknown;
  /** An etag or an `updatedAt`, given back to `save` so it can refuse a stale write. */
  revision?: string;
}

export interface DashboardSummary {
  id: string;
  title: string;
}

/**
 * Where dashboards are saved (decisions 112, 113). tileloom calls these; your backend keeps
 * the data. Only `load` and `save` are required: the others let `useDashboards` list and manage.
 */
export interface DashboardStorage {
  /** `null` when nothing is saved under `id` yet. */
  load(id: string, options: { signal?: AbortSignal }): Promise<StoredDashboard | null>;
  /** Throw `DashboardConflictError` when `revision` isn't the latest. Returns the new revision. */
  save(
    id: string,
    dashboard: unknown,
    options: { revision?: string; signal?: AbortSignal },
  ): Promise<{ revision?: string }>;
  list?(options: { signal?: AbortSignal }): Promise<DashboardSummary[]>;
  create?(dashboard: unknown, options: { signal?: AbortSignal }): Promise<DashboardSummary>;
  rename?(id: string, title: string, options: { signal?: AbortSignal }): Promise<void>;
  remove?(id: string, options: { signal?: AbortSignal }): Promise<void>;
}

/** Thrown by `save` when someone else saved first. tileloom keeps the edits and says so. */
export class DashboardConflictError extends Error {
  constructor(message = 'This dashboard was changed somewhere else since you opened it.') {
    super(message);
    this.name = 'DashboardConflictError';
  }
}

const titleOf = (dashboard: unknown) =>
  String((dashboard as { title?: unknown } | null)?.title ?? 'Untitled');

/**
 * Keeps dashboards in the browser's localStorage, under `prefix`. For prototypes and for apps
 * whose dashboards are personal to one browser. A revision is a counter, so two tabs conflict.
 */
export function localStorageAdapter(prefix = 'tileloom:dashboard:'): DashboardStorage {
  const read = (id: string): { dashboard: unknown; revision: string } | null => {
    const text = globalThis.localStorage?.getItem(prefix + id);
    if (!text) return null;
    try {
      // JSON.parse only: a saved dashboard is data and is never run.
      return JSON.parse(text) as { dashboard: unknown; revision: string };
    } catch {
      return { dashboard: null, revision: '0' };
    }
  };
  const write = (id: string, dashboard: unknown, revision: number) => {
    localStorage.setItem(prefix + id, JSON.stringify({ dashboard, revision: String(revision) }));
    return String(revision);
  };
  const ids = () =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length))
      .sort();
  return {
    load: async (id) => read(id),
    save: async (id, dashboard, { revision }) => {
      const current = read(id);
      if (current && revision !== undefined && current.revision !== revision) {
        throw new DashboardConflictError();
      }
      return { revision: write(id, dashboard, Number(current?.revision ?? 0) + 1) };
    },
    list: async () => ids().map((id) => ({ id, title: titleOf(read(id)?.dashboard) })),
    create: async (dashboard) => {
      const id = globalThis.crypto.randomUUID();
      write(id, dashboard, 1);
      return { id, title: titleOf(dashboard) };
    },
    rename: async (id, title) => {
      const current = read(id);
      if (!current) throw new Error(`There's no dashboard ${id}.`);
      write(id, { ...(current.dashboard as object), title }, Number(current.revision) + 1);
    },
    remove: async (id) => localStorage.removeItem(prefix + id),
  };
}

/**
 * Talks to a REST endpoint: `GET {base}/{id}` (404 when none), `PUT {base}/{id}` with
 * `If-Match`, answered 409 or 412 on a conflict, `GET {base}`, `POST {base}`,
 * `PATCH {base}/{id}` with `{ title }` and `DELETE {base}/{id}`. The revision is the `ETag`.
 * `init` adds headers or credentials to every request.
 */
export function httpAdapter(base: string, init: RequestInit = {}): DashboardStorage {
  const url = (id?: string) => (id === undefined ? base : `${base}/${encodeURIComponent(id)}`);
  const request = async (target: string, options: RequestInit) => {
    const response = await fetch(target, {
      ...init,
      ...options,
      headers: {
        ...(init.headers as Record<string, string>),
        ...(options.headers as Record<string, string>),
      },
    });
    if (response.status === 409 || response.status === 412) throw new DashboardConflictError();
    if (!response.ok && response.status !== 404) {
      throw new Error(`The dashboard server answered ${response.status}.`);
    }
    return response;
  };
  const json = { 'Content-Type': 'application/json' };
  return {
    load: async (id, { signal }) => {
      const response = await request(url(id), { signal });
      if (response.status === 404) return null;
      const revision = response.headers.get('ETag') ?? undefined;
      return { dashboard: await response.json(), ...(revision && { revision }) };
    },
    save: async (id, dashboard, { revision, signal }) => {
      const response = await request(url(id), {
        method: 'PUT',
        body: JSON.stringify(dashboard),
        headers: { ...json, ...(revision && { 'If-Match': revision }) },
        signal,
      });
      if (response.status === 404) throw new Error(`There's no dashboard ${id}.`);
      const next = response.headers.get('ETag') ?? undefined;
      return next ? { revision: next } : {};
    },
    list: async ({ signal }) =>
      (await (await request(url(), { signal })).json()) as DashboardSummary[],
    create: async (dashboard, { signal }) =>
      (await (
        await request(url(), {
          method: 'POST',
          body: JSON.stringify(dashboard),
          headers: json,
          signal,
        })
      ).json()) as DashboardSummary,
    rename: async (id, title, { signal }) => {
      await request(url(id), {
        method: 'PATCH',
        body: JSON.stringify({ title }),
        headers: json,
        signal,
      });
    },
    remove: async (id, { signal }) => {
      await request(url(id), { method: 'DELETE', signal });
    },
  };
}
