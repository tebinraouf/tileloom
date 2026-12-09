import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { Landing } from './landing/Landing';
import './index.css';

const rootRoute = createRootRoute({ component: Outlet });

const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: Landing,
});

const playgroundRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/playground',
  component: () => (
    <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <header className="flex items-center gap-4 border-b border-stone-200 px-6 py-3 dark:border-stone-800">
        <Link to="/" className="font-bold">
          tileloom
        </Link>
        <span className="text-sm text-stone-500">Playground</span>
      </header>
      <main className="p-6">
        <p>
          The full editor playground arrives with the React package. Until then, the{' '}
          <Link to="/" hash="demo" className="underline">
            live demo
          </Link>{' '}
          shows the core engine at work.
        </p>
      </main>
    </div>
  ),
});

const router = createRouter({
  routeTree: rootRoute.addChildren([landingRoute, playgroundRoute]),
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
