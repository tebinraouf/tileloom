import { HeadContent, Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router';
import tileloomCss from '@tileloom/react/styles.css?url';
import pageCss from '../styles.css?url';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'tileloom example: TanStack Start' },
    ],
    // tileloom's stylesheet, then the page's own. tileloom has no theme: the dashboard takes
    // its font and colors from the page.
    links: [
      { rel: 'stylesheet', href: tileloomCss },
      { rel: 'stylesheet', href: pageCss },
    ],
  }),
  component: Root,
  notFoundComponent: NotFound,
});

function Root() {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}

function NotFound() {
  return (
    <main>
      <header>
        <h1>Coffee shop example</h1>
      </header>
      <p>
        There&apos;s no page at this address. <Link to="/">Go to the dashboard</Link>
      </p>
    </main>
  );
}
