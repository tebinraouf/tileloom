import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DashboardSummary } from '../storage';
import { useApp } from './provider';

const listKey = ['tileloom-app', '$dashboards'];

/**
 * The saved dashboards, and functions to create, rename and remove one, through the storage
 * adapter given to `AppProvider` (decision 116). tileloom ships no list UI: build it from this.
 * Each function needs the adapter to have it; otherwise it rejects.
 */
export function useDashboards() {
  const storage = useApp().dashboards?.storage;
  const client = useQueryClient();
  const query = useQuery({
    queryKey: listKey,
    queryFn: ({ signal }): Promise<DashboardSummary[]> => {
      if (!storage?.list) throw new Error('The dashboard storage adapter has no list function.');
      return storage.list({ signal });
    },
  });
  const settled = (id?: string) => {
    void client.invalidateQueries({ queryKey: listKey });
    if (id !== undefined)
      void client.invalidateQueries({ queryKey: ['tileloom-app', '$dashboard', id] });
  };
  const need = <K extends 'create' | 'rename' | 'remove'>(name: K) => {
    const run = storage?.[name];
    if (!run) throw new Error(`The dashboard storage adapter has no ${name} function.`);
    return run;
  };
  const create = useMutation({
    mutationFn: (dashboard: unknown) => need('create')(dashboard, {}),
    onSettled: () => settled(),
  });
  const rename = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => need('rename')(id, title, {}),
    onSettled: (_data, _error, { id }) => settled(id),
  });
  const remove = useMutation({
    mutationFn: (id: string) => need('remove')(id, {}),
    onSettled: (_data, _error, id) => settled(id),
  });
  return {
    dashboards: query.data,
    isLoading: query.isLoading,
    error: query.error,
    create: create.mutateAsync,
    rename: (id: string, title: string) => rename.mutateAsync({ id, title }),
    remove: remove.mutateAsync,
  };
}
