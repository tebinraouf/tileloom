import { createActionRegistry } from '@tileloom/core/actions';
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

// What the context carries for form tiles, which these tests don't render.
const FORMS = {
  actions: createActionRegistry([]),
  editing: false,
  live: true,
  announce: () => {},
};

// What `setup` builds, for tests that change one of its values between renders.
let shared: { live: boolean };

function setup(
  sources: AnyDataSource[],
  context: Record<string, unknown> = {},
  refreshInterval?: number,
  variableDefinitions: DashboardVariable[] = [],
  live = true,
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
    ...FORMS,
  };
  shared = { live };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <DashboardContext.Provider value={{ ...value, live: shared.live }}>
        {children}
      </DashboardContext.Provider>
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

  it('fetches nothing and says "loading" until the dashboard has measured its width', async () => {
    const query = vi.fn(async () => ({ value: 1 }));
    const source = defineDataSource({ id: 's', name: 'S', returns: 'scalar', query });
    const { wrapper } = setup([source], {}, 30, [{ name: 'limit', type: 'number' }], false);
    const { result, rerender } = renderHook(
      () => [
        useWidgetData(widget([{ slot: 'm', dataSourceId: 's' }])),
        // An unregistered data source is an error, but not yet: the tile has no button to offer.
        useWidgetData(widget([{ slot: 'm', dataSourceId: 'nope' }])),
        useWidgetData(widget([])),
        // What a query waits for needs no fetch, so it's known from the start.
        useWidgetData(
          widget([{ slot: 'm', dataSourceId: 's', params: { a: bindVariable('limit') } }]),
        ),
      ],
      { wrapper },
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current.map((state) => state.status)).toEqual([
      'loading',
      'loading',
      'loading',
      'waiting',
    ]);
    expect(query).not.toHaveBeenCalled();

    shared.live = true;
    rerender();
    await waitFor(() => expect(result.current[0]!.status).toBe('success'));
    expect(query).toHaveBeenCalledTimes(1);
    expect(result.current.map((state) => state.status)).toEqual([
      'success',
      'error',
      'success',
      'waiting',
    ]);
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

  describe('when a query gets a new key', () => {
    /** A source that answers for `store` only when the test lets it. */
    function gated() {
      const waiting = new Map<string, (value: { value: string }) => void>();
      const fail = new Set<string>();
      const source = defineDataSource({
        id: 's',
        name: 'S',
        returns: 'scalar',
        query: ({ store }: Record<string, string>) =>
          new Promise<{ value: string }>((resolve, reject) => {
            if (fail.has(store!)) reject(new Error(`no ${store}`));
            else waiting.set(store!, resolve);
          }),
      });
      const answer = (store: string) => act(() => waiting.get(store)?.({ value: store }));
      return { source, answer, fail };
    }

    const other = defineDataSource({
      id: 'other',
      name: 'Other',
      returns: 'scalar',
      query: () => new Promise<{ value: number }>(() => {}),
    });

    function harness(sources: AnyDataSource[]) {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const registries = {
        widgetTypes: createWidgetTypeRegistry([]),
        dataSources: createDataSourceRegistry(sources),
        variables: {},
        labels: defaultLabels,
        ...FORMS,
      };
      let context: Record<string, unknown> = { store: 'a' };
      const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
          <DashboardContext.Provider value={{ ...registries, context }}>
            {children}
          </DashboardContext.Provider>
        </QueryClientProvider>
      );
      return { wrapper, setContext: (next: Record<string, unknown>) => (context = next) };
    }

    const bound = (dataSourceId = 's') =>
      widget([{ slot: 'm', dataSourceId, params: { store: bind('store') } }]);

    it('keeps the previous data, marked as refreshing, until the new data arrives', async () => {
      const { source, answer } = gated();
      const { wrapper, setContext } = harness([source]);
      const { result, rerender } = renderHook((props) => useWidgetData(props), {
        wrapper,
        initialProps: bound(),
      });
      // The first load has nothing to show yet.
      expect(result.current.status).toBe('loading');
      await answer('a');
      await waitFor(() => expect(result.current.status).toBe('success'));
      expect(result.current).toMatchObject({ isRefreshing: false });

      setContext({ store: 'b' });
      rerender(bound());
      expect(result.current).toMatchObject({
        status: 'success',
        isRefreshing: true,
        data: { m: [{ shape: 'scalar', data: { value: 'a' } }] },
      });
      await answer('b');
      await waitFor(() =>
        expect(result.current).toMatchObject({
          status: 'success',
          isRefreshing: false,
          data: { m: [{ data: { value: 'b' } }] },
        }),
      );

      // And again, from the data that arrived last.
      setContext({ store: 'c' });
      rerender(bound());
      expect(result.current).toMatchObject({
        isRefreshing: true,
        data: { m: [{ data: { value: 'b' } }] },
      });
    });

    it('still waits when the new params are missing something', async () => {
      const { source, answer } = gated();
      const { wrapper, setContext } = harness([source]);
      const { result, rerender } = renderHook((props) => useWidgetData(props), {
        wrapper,
        initialProps: bound(),
      });
      await answer('a');
      await waitFor(() => expect(result.current.status).toBe('success'));
      setContext({});
      rerender(bound());
      expect(result.current).toMatchObject({ status: 'waiting', missing: ['store'] });
    });

    it('shows the error when the new query fails', async () => {
      const { source, answer, fail } = gated();
      const { wrapper, setContext } = harness([source]);
      const { result, rerender } = renderHook((props) => useWidgetData(props), {
        wrapper,
        initialProps: bound(),
      });
      await answer('a');
      await waitFor(() => expect(result.current.status).toBe('success'));
      fail.add('b');
      setContext({ store: 'b' });
      rerender(bound());
      await waitFor(() => expect(result.current.status).toBe('error'));
    });

    it("does not show one data source's data for another", async () => {
      const { source, answer } = gated();
      const { wrapper } = harness([source, other]);
      const { result, rerender } = renderHook((props) => useWidgetData(props), {
        wrapper,
        initialProps: bound(),
      });
      await answer('a');
      await waitFor(() => expect(result.current.status).toBe('success'));
      rerender(bound('other'));
      expect(result.current.status).toBe('loading');
    });
  });

  it('needs a <Dashboard> around it', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useWidgetData(widget([])))).toThrow('inside <Dashboard>');
    spy.mockRestore();
  });
});
