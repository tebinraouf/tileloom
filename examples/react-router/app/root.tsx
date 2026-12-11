import type { ReactNode } from 'react';
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  isRouteErrorResponse,
} from 'react-router';
import type { Route } from './+types/root';
// tileloom's stylesheet, then the page's own. tileloom has no theme: the dashboard takes its
// font and colors from the page.
import '@tileloom/react/styles.css';
import './app.css';

export const meta: Route.MetaFunction = () => [{ title: 'tileloom example: React Router' }];

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function Root() {
  return <Outlet />;
}

// Shown for what no route handles, mainly an address with no page. The error's own message is
// never rendered.
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main>
      <header>
        <h1>Coffee shop example</h1>
      </header>
      <p>
        {missing ? "There's no page at this address." : "This page couldn't be shown."}{' '}
        {/* A plain link, so the browser loads the page afresh. <Link> out of this boundary made
            React warn about a script tag in development. */}
        <a href="/">Go to the dashboard</a>
      </p>
    </main>
  );
}
