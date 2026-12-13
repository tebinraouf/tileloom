import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import type { Page, QueryPlan } from '../plan';
import { listRecords } from '../records';
import { useApp } from './provider';

type Row = { id: string } & Record<string, unknown>;

/**
 * Every query on an entity starts with this key, so a write invalidates all of them at once:
 * lists, records and related lists on other pages (decision 174).
 */
export const entityKey = (entity: string) => ['tileloom-app', entity] as const;

function entityOf(app: ReturnType<typeof useApp>['app'], name: string) {
  const entity = app.catalog.entities[name];
  if (!entity) throw new Error(`No entity named "${name}".`);
  return entity;
}

export function useRecords(entity: string, plan: QueryPlan<Row>) {
  const { app, context } = useApp();
  const definition = entityOf(app, entity);
  return useQuery({
    queryKey: [...entityKey(entity), 'list', plan],
    queryFn: () => listRecords<Row>(definition, plan, context),
    placeholderData: keepPreviousData,
  });
}

export function useRecord(entity: string, id: string | undefined) {
  const { app, context } = useApp();
  const definition = entityOf(app, entity);
  return useQuery({
    queryKey: [...entityKey(entity), 'get', id],
    queryFn: async () => ((await definition.source.get(id!, context)) as Row | null) ?? null,
    enabled: id !== undefined,
  });
}

type Snapshot = [QueryKey, unknown][];

/** Applies a change to every cached list and record of the entity, and returns what was there. */
function patchCache(
  client: QueryClient,
  entity: string,
  id: string,
  change: (row: Row) => Row | null,
): Snapshot {
  const snapshot = client.getQueriesData({ queryKey: entityKey(entity) });
  for (const [key, data] of snapshot) {
    if (!data) continue;
    if (key[2] === 'get' && key[3] === id) {
      client.setQueryData(key, change(data as Row));
    } else if (key[2] === 'list') {
      const page = data as Page<Row>;
      const rows = page.rows.flatMap((row) => {
        if (row.id !== id) return [row];
        const next = change(row);
        return next ? [next] : [];
      });
      client.setQueryData(key, { rows, total: page.total - (page.rows.length - rows.length) });
    }
  }
  return snapshot;
}

export type RecordChange =
  | { type: 'create'; input: Record<string, unknown> }
  | { type: 'update'; id: string; patch: Record<string, unknown> }
  | { type: 'remove'; id: string };

/**
 * Creates, updates or removes a record. Updates and removals show at once in every cached list
 * and record, roll back if the source fails, and every query on the entity refetches after.
 */
export function useChangeRecord(entity: string) {
  const { app, context } = useApp();
  const client = useQueryClient();
  const source = entityOf(app, entity).source;
  return useMutation({
    mutationFn: async (change: RecordChange): Promise<Row | null> => {
      if (change.type === 'create') {
        if (!source.create) throw new Error(`${entity} records can't be created.`);
        return (await source.create(change.input, context)) as Row;
      }
      if (change.type === 'update') {
        if (!source.update) throw new Error(`${entity} records can't be edited.`);
        return (await source.update(change.id, change.patch, context)) as Row;
      }
      if (!source.remove) throw new Error(`${entity} records can't be removed.`);
      await source.remove(change.id, context);
      return null;
    },
    onMutate: async (change) => {
      if (change.type === 'create') return { snapshot: [] as Snapshot };
      await client.cancelQueries({ queryKey: entityKey(entity) });
      const snapshot = patchCache(client, entity, change.id, (row) =>
        change.type === 'update' ? { ...row, ...change.patch } : null,
      );
      return { snapshot };
    },
    onError: (_error, _change, saved) => {
      for (const [key, data] of saved?.snapshot ?? []) client.setQueryData(key, data);
    },
    onSettled: () => client.invalidateQueries({ queryKey: entityKey(entity) }),
  });
}

/**
 * Runs a catalog action on a record: shows its optimistic change at once, rolls it back if the
 * action fails, then refetches the record's entity and each entity the action changes.
 */
export function useRunAction(name: string) {
  const { app, context } = useApp();
  const client = useQueryClient();
  const action = app.catalog.actions?.[name];
  if (!action) throw new Error(`No action named "${name}".`);
  const nameOf = (entity: unknown) =>
    Object.keys(app.catalog.entities).find((key) => app.catalog.entities[key] === entity)!;
  const entity = nameOf(action.entity);
  return useMutation({
    mutationFn: (record: Row) => action.run(record, context),
    onMutate: async (record) => {
      if (!action.optimistic) return { snapshot: [] as Snapshot };
      await client.cancelQueries({ queryKey: entityKey(entity) });
      const patch = action.optimistic(record) as Record<string, unknown>;
      return { snapshot: patchCache(client, entity, record.id, (row) => ({ ...row, ...patch })) };
    },
    onError: (_error, _record, saved) => {
      for (const [key, data] of saved?.snapshot ?? []) client.setQueryData(key, data);
    },
    onSettled: () =>
      Promise.all(
        [action.entity, ...(action.changes ?? [])].map((changed) =>
          client.invalidateQueries({ queryKey: entityKey(nameOf(changed)) }),
        ),
      ),
  });
}
