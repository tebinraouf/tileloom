import { QueryClient, QueryClientContext, QueryClientProvider } from '@tanstack/react-query';
import { createStore, useSelector } from '@tanstack/react-store';
import { createContext, useContext, useState, type ReactNode } from 'react';
import type { App } from '../app';
import type { HostContext } from '../entity';
import type { StateDeclaration } from '../spec';
import type { AppBlocks, AppDashboards } from './extensions';

/** Where to go: a path under the app's base, and the URL's search values. */
export interface Location {
  path: string;
  search?: Readonly<Record<string, string>>;
}

/**
 * The host router, as the app sees it (decision 169). A few lines adapt any router: see
 * `useBrowserRouter`, and the examples for TanStack Router, Next.js and React Router.
 */
export interface AppRouter {
  /** The current path under the app's base, starting with `/`. */
  path: string;
  search: Readonly<Record<string, string>>;
  navigate(to: Location, options?: { replace?: boolean }): void;
  /** The `href` for a link. Defaults to the path and search as they are. */
  href?(to: Location): string;
}

type Scoped = { app: Record<string, unknown>; page: Record<string, unknown>; pageRoute: string };

const createAppStore = () => createStore<Scoped>({ app: {}, page: {}, pageRoute: '' });

interface AppContextValue {
  app: App;
  router: AppRouter;
  context: HostContext;
  locale: string;
  store: ReturnType<typeof createAppStore>;
  blocks: AppBlocks;
  dashboards: AppDashboards | undefined;
}

const AppContext = createContext<AppContextValue | null>(null);

export interface AppProviderProps {
  app: App;
  router: AppRouter;
  /** Host values such as the signed-in user, for `$ctx` bindings and the sources. */
  context?: HostContext;
  /** For numbers and dates, the same on the server and in the browser. Defaults to `en-US`. */
  locale?: string;
  /** React components the spec names as blocks or pages (decision 178). */
  blocks?: AppBlocks;
  /** Where dashboard pages load from and save to (decision 172). */
  dashboards?: AppDashboards;
  /** Used when the host has no `QueryClientProvider` above this one. */
  queryClient?: QueryClient;
  children: ReactNode;
}

export function AppProvider({
  app,
  router,
  context = {},
  locale = 'en-US',
  blocks = {},
  dashboards,
  queryClient,
  children,
}: AppProviderProps) {
  const [store] = useState(createAppStore);
  const hostClient = useContext(QueryClientContext);
  const [ownClient] = useState(() => (hostClient || queryClient ? null : new QueryClient()));
  const value = { app, router, context, locale, store, blocks, dashboards };
  const tree = <AppContext.Provider value={value}>{children}</AppContext.Provider>;
  const client = queryClient ?? (hostClient ? null : ownClient);
  return client ? <QueryClientProvider client={client}>{tree}</QueryClientProvider> : tree;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('Wrap the app in <AppProvider>.');
  return value;
}

// ---------------------------------------------------------------------------------------------
// Shared state (decision 173). A value kept in the URL lives only there; the others live in a
// TanStack Store, page values only while the page they were set on is open.
// ---------------------------------------------------------------------------------------------

/** A URL value read for a declaration's type: `''` is no value, a date range is `from..to`. */
export function parse(declaration: Pick<StateDeclaration<never>, 'type'>, raw: string): unknown {
  if (raw === '') return undefined;
  if (declaration.type === 'number') {
    const number = Number(raw);
    return Number.isFinite(number) ? number : undefined;
  }
  if (declaration.type === 'dateRange') {
    const [from, to] = raw.split('..');
    return from && to ? { from, to } : undefined;
  }
  return raw;
}

export function serialize(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'object' && 'from' in value && 'to' in value) {
    return `${String(value.from)}..${String(value.to)}`;
  }
  return String(value);
}

/** The values of every state the app declares, for the current page. */
export function useStateValues(pageRoute: string): Record<string, unknown> {
  const { app, router, context, store } = useApp();
  const scoped = useSelector(store, (state) => state);
  const values: Record<string, unknown> = {};
  for (const [name, declaration] of Object.entries(app.state)) {
    const fallback = declaration.default;
    const byDefault =
      fallback && typeof fallback === 'object' && '$ctx' in fallback
        ? context[fallback.$ctx]
        : fallback;
    if (declaration.url) {
      values[name] = name in router.search ? parse(declaration, router.search[name]!) : byDefault;
      continue;
    }
    const bucket =
      declaration.scope === 'app' ? scoped.app : scoped.pageRoute === pageRoute ? scoped.page : {};
    values[name] = name in bucket ? bucket[name] : byDefault;
  }
  return values;
}

/** A setter for one state value. */
export function useSetState(pageRoute: string): (name: string, value: unknown) => void {
  const { app, router, store } = useApp();
  return (name, value) => {
    const declaration = app.state[name];
    if (!declaration) return;
    if (declaration.url) {
      router.navigate(
        { path: router.path, search: { ...router.search, [name]: serialize(value) } },
        { replace: true },
      );
    } else if (declaration.scope === 'app') {
      store.setState((state) => ({ ...state, app: { ...state.app, [name]: value } }));
    } else {
      store.setState((state) => ({
        ...state,
        pageRoute,
        page: { ...(state.pageRoute === pageRoute ? state.page : {}), [name]: value },
      }));
    }
  };
}

/** Where a link to `path` goes: app-wide values in the URL come along, page ones don't. */
export function useLinkTo(): (path: string) => Location {
  const { app, router } = useApp();
  return (path) => {
    const search: Record<string, string> = {};
    for (const [name, declaration] of Object.entries(app.state)) {
      const value = router.search[name];
      if (declaration.url && declaration.scope === 'app' && value !== undefined) {
        search[name] = value;
      }
    }
    return { path, search };
  };
}

export function hrefOf(router: AppRouter, to: Location): string {
  if (router.href) return router.href(to);
  const query = new URLSearchParams(to.search ?? {}).toString();
  return query ? `${to.path}?${query}` : to.path;
}
