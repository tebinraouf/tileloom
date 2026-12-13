import { createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen.ts';

// TanStack Start calls this for every request on the server and once in the browser.
export function getRouter() {
  return createRouter({ routeTree, scrollRestoration: true });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
