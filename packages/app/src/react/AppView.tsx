import { lazy, Suspense, useEffect, useState } from 'react';
import { matchRoute } from '../routes';
import type { BlockView, DetailView, FormView, ListView } from '../spec';
import { BlockPage, DetailPage, FormPage, ListPage, Notice } from './pages';
import { useApp, useSetState, useStateValues, type AppRouter, type Location } from './provider';
import { Link } from './ui';

const DashboardPage = lazy(() => import('./dashboard-page'));

/** The app's navigation, from the spec's `nav`. */
export function AppNav({ className }: { className?: string }) {
  const { app, router } = useApp();
  const current = matchRoute(app.routes, router.path)?.route.path;
  return (
    <nav aria-label={app.title} className={className ?? 'tl:block'}>
      <ul className="tl:flex tl:flex-col tl:gap-1">
        {app.nav.map((item) => {
          const active =
            current === item.path || (item.path !== '/' && current?.startsWith(`${item.path}/`));
          return (
            <li key={item.name} className="tl:list-none">
              <Link
                to={item.path}
                current={!!active}
                className={`tl:block tl:rounded-md tl:px-3 tl:py-1.5 tl:text-sm tl:text-inherit tl:no-underline tl:hover:bg-accent ${active ? 'tl:bg-accent tl:font-medium' : ''}`}
              >
                {item.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The page for the router's current path. */
export function AppPage() {
  const { app, router } = useApp();
  const match = matchRoute(app.routes, router.path);
  const routeName = match?.route.name ?? '';
  const state = useStateValues(routeName);
  const setValue = useSetState(routeName);
  if (!match) {
    return (
      <p role="alert" className="tl:py-6 tl:text-sm">
        There's no page at {router.path}.
      </p>
    );
  }
  const { route, params } = match;
  const props = { params, state, setState: setValue };
  const view = route.view;
  // `key` gives each route its own component state: a new page starts at its first page of rows.
  if ('list' in view) {
    return (
      <ListPage
        key={route.name}
        view={view as ListView<never, never, string>}
        title={route.title}
        {...props}
      />
    );
  }
  if ('detail' in view) {
    return <DetailPage key={route.name} view={view as DetailView<never, never>} {...props} />;
  }
  if ('form' in view) {
    return <FormPage key={route.name} view={view as FormView<never, never>} {...props} />;
  }
  if ('dashboard' in view) {
    return (
      <Suspense fallback={<Notice>Loading…</Notice>}>
        <DashboardPage
          key={route.name}
          name={view.dashboard}
          editable={view.editable}
          filtersInUrl={view.filtersInUrl}
          title={route.title}
          state={state}
        />
      </Suspense>
    );
  }
  return <BlockPage key={route.name} view={view as BlockView} {...props} />;
}

/** The navigation beside the page: the whole app in one component. */
export function AppView() {
  const { app } = useApp();
  return (
    <div className="tl-root tl:flex tl:min-h-full tl:gap-6">
      <aside className="tl:w-48 tl:shrink-0">
        <p className="tl:px-3 tl:pb-3 tl:font-semibold">{app.title}</p>
        <AppNav />
      </aside>
      <main className="tl:min-w-0 tl:flex-1">
        <AppPage />
      </main>
    </div>
  );
}

function read(base: string): { path: string; search: Record<string, string> } {
  const { pathname, search } = window.location;
  const path = pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  return {
    path: path.startsWith('/') ? path : `/${path}`,
    search: Object.fromEntries(new URLSearchParams(search)),
  };
}

/**
 * A router on the browser's history, for a host without one (a Vite app). `base` is where the
 * app is mounted: `/crm` serves `/crm/deals` as `/deals`.
 */
export function useBrowserRouter(base = ''): AppRouter {
  const [location, setLocation] = useState(() =>
    typeof window === 'undefined' ? { path: '/', search: {} } : read(base),
  );
  useEffect(() => {
    const update = () => setLocation(read(base));
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, [base]);
  const href = (to: Location) => {
    const query = new URLSearchParams(to.search ?? {}).toString();
    return `${base}${to.path === '/' && base ? '' : to.path}${query ? `?${query}` : ''}` || '/';
  };
  return {
    ...location,
    href,
    navigate(to, options) {
      window.history[options?.replace ? 'replaceState' : 'pushState'](null, '', href(to));
      setLocation({ path: to.path, search: { ...to.search } });
      if (!options?.replace) window.scrollTo?.(0, 0);
    },
  };
}
