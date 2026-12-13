import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import * as z from 'zod';
import { defineApp } from '../app';
import { defineEntity } from '../entity';
import { defineCatalog } from '../spec';
import { localStorageAdapter, type DashboardStorage } from '../storage';
import { useDashboards } from './dashboards';
import { AppProvider } from './provider';

const user = defineEntity({
  name: 'User',
  plural: 'Users',
  fields: z.object({ id: z.string(), name: z.string() }),
  title: 'name',
  source: { list: async () => ({ rows: [], total: 0 }), get: async () => null },
});
const app = defineApp(defineCatalog({ entities: { user } }), {
  title: 'T',
  resources: {
    users: { entity: 'user', list: { columns: ['name'] }, detail: { fields: ['name'] } },
  },
  nav: ['users'],
});
const router = { path: '/', search: {}, navigate: () => {} };

function wrapper(storage: DashboardStorage) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <AppProvider
      app={app}
      router={router}
      queryClient={queryClient}
      dashboards={{ widgetTypes: [], dataSources: [], storage }}
    >
      {children}
    </AppProvider>
  );
}

describe('useDashboards', () => {
  beforeEach(() => localStorage.clear());

  it('lists, creates, renames and removes through the adapter, refreshing the list', async () => {
    const { result } = renderHook(useDashboards, { wrapper: wrapper(localStorageAdapter()) });
    await waitFor(() => expect(result.current.dashboards).toEqual([]));
    let id = '';
    await act(async () => {
      ({ id } = await result.current.create({ title: 'Sales' }));
    });
    await waitFor(() => expect(result.current.dashboards).toEqual([{ id, title: 'Sales' }]));
    await act(() => result.current.rename(id, 'Revenue'));
    await waitFor(() => expect(result.current.dashboards).toEqual([{ id, title: 'Revenue' }]));
    await act(() => result.current.remove(id));
    await waitFor(() => expect(result.current.dashboards).toEqual([]));
  });

  it('says which function the adapter lacks', async () => {
    const bare: DashboardStorage = { load: async () => null, save: async () => ({}) };
    const { result } = renderHook(useDashboards, { wrapper: wrapper(bare) });
    await waitFor(() => expect(result.current.error?.message).toMatch(/no list function/));
    await expect(result.current.create({})).rejects.toThrow('no create function');
  });
});
