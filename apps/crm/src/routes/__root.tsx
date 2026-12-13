import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router';
import { QueryClient } from '@tanstack/react-query';
import { AppProvider, AppView } from '@tileloom/app/react';
import { useTanStackRouter } from '@tileloom/app/tanstack-router';
import tileloomCss from '@tileloom/react/styles.css?url';
import { useState } from 'react';
import { crm } from '../app.ts';
import { dashboards } from '../dashboards.ts';
import { getSession } from '../session.functions.ts';
import pageCss from '../styles.css?url';

export const Route = createRootRoute({
  loader: () => getSession(),
  // The page shows this user's records, so no shared cache may keep it.
  headers: () => ({ 'Cache-Control': 'private, no-store' }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: crm.title },
    ],
    links: [
      { rel: 'stylesheet', href: tileloomCss },
      { rel: 'stylesheet', href: pageCss },
    ],
  }),
  component: Root,
});

// The whole app renders here, above the routes, so its state and cache last across pages. The
// child routes only make every path a match.
function Root() {
  const session = Route.useLoaderData();
  const router = useTanStackRouter();
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } }),
  );
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <div className="shell">
          <p className="signed-in">
            Signed in as user {session.userId} ({session.role})
          </p>
          <AppProvider
            app={crm}
            router={router}
            context={session}
            dashboards={dashboards}
            queryClient={queryClient}
          >
            <AppView />
          </AppProvider>
        </div>
        <Scripts />
      </body>
    </html>
  );
}
