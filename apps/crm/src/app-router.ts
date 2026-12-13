import { useLocation, useNavigate } from '@tanstack/react-router';
import type { AppRouter, Location } from '@tileloom/app/react';

const hrefOf = (to: Location) => {
  const query = new URLSearchParams(to.search ?? {}).toString();
  return query ? `${to.path}?${query}` : to.path;
};

/**
 * TanStack Router as the app sees it. The search is read from the raw string, because the
 * router's own parser turns `?owner=7` into a number and the app's state is strings.
 */
export function useTanStackAppRouter(): AppRouter {
  const location = useLocation();
  const navigate = useNavigate();
  return {
    path: location.pathname,
    search: Object.fromEntries(new URLSearchParams(location.searchStr)),
    href: hrefOf,
    navigate: (to, options) => void navigate({ href: hrefOf(to), replace: options?.replace }),
  };
}
