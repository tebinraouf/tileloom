import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  bind,
  bindVariable,
  createDataSourceRegistry,
  createWidgetTypeRegistry,
  defineDataSource,
  variableDefaults,
  type AnyDataSource,
  type DashboardVariable,
  type WidgetInstance,
} from '@tileloom/core';
import { DashboardContext } from './dashboard-context';
import { defaultLabels } from './labels';
import { UnknownDataSourceError, useWidgetData } from './use-widget-data';

function setup(
  sources: AnyDataSource[],
  context: Record<string, unknown> = {},
  refreshInterval?: number,
  variableDefinitions: DashboardVariable[] = [],
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const value = {
    widgetTypes: createWidgetTypeRegistry([]),
    dataSources: createDataSourceRegistry(sources),
    context,
    variableDefinitions,
    variables: variableDefaults(variableDefinitions),
    labels: defaultLabels,
    refreshInterval,
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>
    </QueryClientProvider>
  );
  return { wrapper, client };
}

const widget = (queries: WidgetInstance['queries']): WidgetInstance => ({
  id: 'w',
  type: 'kpi',
  queries,
});

describe('useWidgetData', () => {
  it('groups results by slot in saved order', async () => {
    const a = defineDataSource({
      id: 'a',
      name: 'A',
      returns: 'scalar',
      query: async () => ({ value: 1 }),
    });
    const b = defineDataSource({
      id: 'b',
      name: 'B',
      returns: 'scalar',
      query: async () => ({ value: 2 }),
    });
    const { wrapper } = setup([a, b]);
    const { result } = renderHook(
      () =>
        useWidgetData(
          widget([
            { slot: 'main', dataSourceId: 'b' },
            { slot: 'compare', dataSourceId: 'a' },
            { slot: 'main', dataSourceId: 'a' },
          ]),
        ),
      { wrapper },
    );
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(result.current).toMatchObject({
      data: {
        main: [
          { shape: 'scalar', data: { value: 2 } },
          { shape: 'scalar', data: { value: 1 } },
        ],
        compare: [{ shape: 'scalar', data: { value: 1 } }],
      },
    });
  });

  it('shares one request between queries with the same source and resolved params', async () => {
    const query = vi.fn(async () => ({ value: 1 }));
    const source = defineDataSource({ id: 's', name: 'S', returns: 'scalar', query });
    const { wrapper } = setup([source], { id: 'x' });
    const { result } = renderHook(
      () => [
        useWidgetData(widget([{ slot: 'm', dataSourceId: 's', params: { id: bind('id') } }])),
        useWidgetData(widget([{ slot: 'm', dataSourceId: 's', params: { id: 'x' } }])),
      ],
      { wrapper },
    );
    await waitFor(() => expect(result.current[1]!.status).toBe('success'));
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('reports every missing context path once, without calling any source', () => {
    const query = vi.fn(async () => ({ value: 1 }));
    const source = defineDataSource({ id: 's', name: 'S', returns: 'scalar', query });
    const { wrapper } = setup([source]);
    const { result } = renderHook(
      () =>
        useWidgetData(
          widget([
            { slot: 'm', dataSourceId: 's', params: { a: bind('a'), b: bind('b') } },
            { slot: 'n', dataSourceId: 's', params: { a: bind('a') } },
          ]),
        ),
      { wrapper },
    );
    expect(result.current).toMatchObject({ status: 'waiting', missing: ['a', 'b'] });
    expect(query).not.toHaveBeenCalled();
  });

  it('resolves $var params from the variables and waits for the ones without a value', async () => {
    const query = vi.fn(async () => ({ value: 1 }));
    const source = defineDataSource({ id: 's', name: 'S', returns: 'scalar', query });
    const { wrapper } = setup([source], { region: 'context' }, undefined, [
      { name: 'region', type: 'text', label: 'Region', default: 'north' },
      { name: 'limit', type: 'number', label: 'Limit' },
    ]);
    const params = { region: bindVariable('region') };
    const { result } = renderHook(
      () => [
        useWidgetData(widget([{ slot: 'm', dataSourceId: 's', params }])),
        useWidgetData(
          widget([
            { slot: 'm', dataSourceId: 's', params: { a: bindVariable('limit'), b: bind('b') } },
            { slot: 'n', dataSourceId: 's', params: { a: bindVariable('limit') } },
          ]),
        ),
      ],
      { wrapper },
    );
    await waitFor(() => expect(result.current[0]!.status).toBe('success'));
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith({ region: 'north' }, expect.anything());
    expect(result.current[1]).toMatchObject({ status: 'waiting', missing: ['b', 'Limit'] });
  });

  it('collects failures, including unknown data sources', async () => {
    const failure = new Error('HTTP 500');
    const bad = defineDataSource({
      id: 'bad',
      name: 'Bad',
      returns: 'scalar',
      query: async () => {
        throw failure;
      },
    });
    const { wrapper } = setup([bad]);
    const { result } = renderHook(
      () =>
        useWidgetData(
          widget([
            { slot: 'm', dataSourceId: 'bad' },
            { slot: 'n', dataSourceId: 'missing' },
          ]),
        ),
      { wrapper },
    );
    await waitFor(() => expect(result.current).toMatchObject({ failures: [{}, {}] }));
    if (result.current.status !== 'error') throw new Error('unreachable');
    expect(result.current.failures).toEqual([
      { slot: 'm', dataSourceId: 'bad', error: failure },
      { slot: 'n', dataSourceId: 'missing', error: expect.any(UnknownDataSourceError) },
    ]);
  });

  it('refetches every query and flags the background refresh', async () => {
    let calls = 0;
    let release: () => void = () => {};
    const source = defineDataSource({
      id: 's',
      name: 'S',
      returns: 'scalar',
      query: () =>
        new Promise<{ value: number }>((resolve) => {
          calls += 1;
          if (calls === 1) resolve({ value: calls });
          else release = () => resolve({ value: calls });
        }),
    });
    const { wrapper } = setup([source]);
    const { result } = renderHook(() => useWidgetData(widget([{ slot: 'm', dataSourceId: 's' }])), {
      wrapper,
    });
    await waitFor(() => expect(result.current.status).toBe('success'));
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current).toMatchObject({ isRefreshing: true }));
    expect(result.current).toMatchObject({ data: { m: [{ data: { value: 1 } }] } });
    act(() => release());
    await waitFor(() =>
      expect(result.current).toMatchObject({
        isRefreshing: false,
        data: { m: [{ data: { value: 2 } }] },
      }),
    );
  });

  it("refreshes on the widget's interval", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const query = vi.fn(async () => ({ value: 1 }));
      const source = defineDataSource({ id: 's', name: 'S', returns: 'scalar', query });
      const { wrapper } = setup([source]);
      const { result } = renderHook(
        () => useWidgetData({ ...widget([{ slot: 'm', dataSourceId: 's' }]), refreshInterval: 5 }),
        { wrapper },
      );
      await waitFor(() => expect(result.current.status).toBe('success'));
      expect(query).toHaveBeenCalledTimes(1);
      await act(() => vi.advanceTimersByTimeAsync(5_000));
      await waitFor(() => expect(query).toHaveBeenCalledTimes(2));
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    { name: "the dashboard's interval when the widget has none", own: undefined, every: 10_000 },
    { name: "its own interval over the dashboard's", own: 30, every: 30_000 },
  ])('refreshes on $name', async ({ own, every }) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const query = vi.fn(async () => ({ value: 1 }));
      const source = defineDataSource({ id: 's', name: 'S', returns: 'scalar', query });
      const { wrapper } = setup([source], {}, 10);
      const { result } = renderHook(
        () =>
          useWidgetData({ ...widget([{ slot: 'm', dataSourceId: 's' }]), refreshInterval: own }),
        { wrapper },
      );
      await waitFor(() => expect(result.current.status).toBe('success'));
      await act(() => vi.advanceTimersByTimeAsync(every - 1_000));
      expect(query).toHaveBeenCalledTimes(1);
      await act(() => vi.advanceTimersByTimeAsync(1_000));
      await waitFor(() => expect(query).toHaveBeenCalledTimes(2));
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    { name: 'widget', own: 2_592_000, shared: undefined },
    { name: 'dashboard', own: undefined, shared: 2_592_000 },
  ])(
    'does not refetch early when the $name interval is longer than a timer can wait',
    async ({ own, shared }) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const query = vi.fn(async () => ({ value: 1 }));
        const source = defineDataSource({ id: 's', name: 'S', returns: 'scalar', query });
        const { wrapper } = setup([source], {}, shared);
        const { result } = renderHook(
          () =>
            useWidgetData({ ...widget([{ slot: 'm', dataSourceId: 's' }]), refreshInterval: own }),
          { wrapper },
        );
        await waitFor(() => expect(result.current.status).toBe('success'));
        await act(() => vi.advanceTimersByTimeAsync(60_000));
        expect(query).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it('does not refresh by itself when neither sets an interval', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const query = vi.fn(async () => ({ value: 1 }));
      const source = defineDataSource({ id: 's', name: 'S', returns: 'scalar', query });
      const { wrapper } = setup([source]);
      const { result } = renderHook(
        () => useWidgetData(widget([{ slot: 'm', dataSourceId: 's' }])),
        { wrapper },
      );
      await waitFor(() => expect(result.current.status).toBe('success'));
      await act(() => vi.advanceTimersByTimeAsync(3_600_000));
      expect(query).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('needs a <Dashboard> around it', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useWidgetData(widget([])))).toThrow('inside <Dashboard>');
    spy.mockRestore();
  });
});
