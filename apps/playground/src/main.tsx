import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
  RouterProvider,
} from '@tanstack/react-router';
import { FIRST_DOC } from './docs/registry';
import { Landing } from './landing/Landing';
import './index.css';

// GitHub Pages also serves each folder's index.html by its own name (/docs/vite/index.html).
// The routes don't know that name, so show the folder's address instead.
if (window.location.pathname.endsWith('/index.html')) {
  const { pathname, search, hash } = window.location;
  window.history.replaceState(null, '', pathname.slice(0, -'index.html'.length) + search + hash);
}

const rootRoute = createRootRoute({ component: Outlet });

const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: Landing,
});

const playgroundRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/playground',
  // Loaded on first visit, so the landing page doesn't download the editor and the charts.
  component: lazyRouteComponent(() => import('./playground/Playground'), 'Playground'),
});

// /docs has no page of its own; it opens the first one.
const docsIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/docs',
  beforeLoad: () => {
    throw redirect({ to: '/docs/$slug', params: { slug: FIRST_DOC }, replace: true });
  },
});

const docsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/docs/$slug',
  // The docs shell is one chunk and each page another, so the landing page pays for neither.
  component: lazyRouteComponent(() => import('./docs/DocsLayout'), 'DocsLayout'),
});

const router = createRouter({
  routeTree: rootRoute.addChildren([landingRoute, playgroundRoute, docsIndexRoute, docsRoute]),
  basepath: import.meta.env.BASE_URL,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
