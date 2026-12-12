# tileloom example: Next.js

A Next.js App Router app showing a tileloom dashboard the way a real app would use it: a server
component loads the saved dashboard and the tiles' data, so the first response already shows the
numbers; after that the tiles get their data from route handlers, and Save is a server action.
The signed-in user decides what the page shows and may do. Everything in it is made up: a
coffee-shop chain with two stores and three months of generated sales.

## Run it

```sh
npx degit tebinraouf/tileloom/examples/next my-dashboard
cd my-dashboard
npm install
npm run dev
```

Open http://127.0.0.1:3000. You need Node 22 or newer.

`npm run build` and `npm start` run the production build on the same address.

The copy has no `.gitignore`. If you keep it in git, ignore `node_modules`, `.next`,
`next-env.d.ts` and `data` (the saved dashboard), and also `AGENTS.md`, which `next dev` writes,
unless you want that file.

The app reads these environment variables:

- `PORT`: the port to listen on. The default is 3000.
- `DASHBOARD_FILE`: where the dashboard is saved. The default is `data/dashboard.json`.
- `DEMO_USER`: `manager` (the default) or `viewer`.

All three work with `npm run dev` too.

`next start` doesn't read a `HOST` variable. Both scripts pass `--hostname 127.0.0.1`, this
machine only, because the example has no sign-in. To listen elsewhere:
`npm start -- --hostname 0.0.0.0`.

If the page says it couldn't load the dashboard, the terminal says why; a `DEMO_USER` that isn't
`manager` or `viewer` is one reason.

## What to try

1. Open the page's source (View Source). Revenue and Top products are in the HTML, and the
   Network tab shows no request to `/api/stores/` on the first load.
2. Change **Category** or **Period** above the tiles. Each tile asks the server again with the
   new values. Change it back within a minute and nothing is asked: the browser keeps each
   answer for 60 seconds.
3. Log a sale in the form tile. Revenue, Items sold per day and Top products fetch again. The
   sale lands on 30 November 2026, the last day of the sample data, and is forgotten when the
   server restarts.
4. Press **Edit**, move a tile or add a widget, and **Save**. The dashboard is written to
   `data/dashboard.json` and is still there after a reload or a restart. Delete the file to get
   the starter dashboard back.
5. Stop the server and start it as someone who may only look: `DEMO_USER=viewer npm run dev`.
   The Edit button is gone, the form says the account can't use it, and the server refuses a
   save or a sale from that user even if the request is sent by hand.

## How it fits together

What Next.js serves (`app/`):

- `layout.tsx` has the `<html>` element and the title, and imports tileloom's stylesheet.
- `page.tsx` is a server component. It reads the user and the saved dashboard, fetches the
  tiles' data and renders `<StoreDashboard>`.
- `error.tsx` is shown when `page.tsx` throws.
- `save-dashboard.ts` is the server action that saves the dashboard.
- `globals.css` is the page's own styling.
- `api/http.ts` isn't a route. It reads request bodies and writes responses for the routes.
- `api/stores/[storeId]/revenue/route.ts`, `items-per-day/route.ts` and `top-products/route.ts`
  each answer one `GET`.
- `api/stores/[storeId]/sales/route.ts` answers the `POST` that logs a sale.
- `api/[[...path]]/route.ts` answers any other address at or under `/api` with a JSON 404.

What runs in the browser (`client/`):

- `dashboard.tsx` starts with `'use client'`. It renders `<Dashboard>`, has its save callback
  and holds the page's `QueryClient`.
- `data-sources.ts` has the three data sources. Each calls one route handler.
- `actions.ts` has the "Log a sale" action behind the form tile.
- `api.ts` is a small `fetch` wrapper for the server's JSON.

What runs only on the server (`server/`):

- `data-sources.ts` has the same three data sources for the server. Each calls a function in
  `shared/handlers.ts` directly, as the signed-in user.

Shared by every example (`shared/`):

- `catalog.ts` has the stores, the products and the schemas the page and the server both use.
- `starter-dashboard.ts` is the dashboard shown until someone saves one.
- `session.ts` says who is signed in and what they may do.
- `sales.ts` generates the sample sales and keeps the logged ones.
- `dashboard-store.ts` reads and writes the saved dashboard, a JSON file.
- `handlers.ts` is what each endpoint does: check the user, check the input, answer.

`app/page.tsx` is a server component. It reads who is signed in and the saved dashboard, fetches
the tiles' data, and passes all three to `client/dashboard.tsx` as plain JSON. That file starts
with `'use client'` and renders `<Dashboard>`. Data sources, actions and `onSave` are functions,
and functions can't be passed from a server component, so they live on the client side.

A data source is your code calling your API. Each one here fetches from a route handler under
`app/api/stores/[storeId]/` and turns the server's answer into a scalar, a series or a table.
tileloom passes the params, which come from the page's context and the filters, and an abort
signal.

`onSave` calls `saveDashboard`, a server action in `app/save-dashboard.ts`. A server action is a
POST endpoint that anyone can call with any body, so it takes `unknown`, asks the server who is
signed in, and runs tileloom's `loadDashboard` on the input before writing. It returns a status
instead of throwing; the client turns a refusal into a rejected promise, which is how tileloom
knows to keep the user's changes. The file is checked with `loadDashboard` again each time it is
read, so a file that was damaged, or edited by hand into something invalid, never reaches the
page.

After a save the client component keeps the saved dashboard in state. If other server-rendered
parts of your app show it, call `refresh()` or `revalidatePath()` in the action as well.

tileloom's actions (`client/actions.ts`, the form tile) and Next.js server actions
(`app/save-dashboard.ts`) share a word and nothing else.

The signed-in user decides three things: the `context` (`{ storeId }`, the user's store),
`canEdit`, and which actions the page registers. The server component passes the session as a
prop, and the page uses it only to decide what to show. The server checks again on every
request, because a request doesn't have to come from the page.

## Data on the first response

`app/page.tsx` asks tileloom which requests the saved dashboard makes (`dashboardQueries` from
`@tileloom/core/queries`), runs them on the server into a new TanStack `QueryClient`, and passes
`dehydrate(queryClient)` to the client component. `client/dashboard.tsx` creates its own
`QueryClient`, calls `hydrate`, and gives it to `<Dashboard queryClient>`. The tiles are in the
HTML with their data, and the browser makes no data request until something changes.

- The server's data sources (`server/data-sources.ts`) don't call this app over HTTP. They call
  the functions the route handlers call, with the user from the session, so the same checks
  run. They must have the same ids and return the same results as `client/data-sources.ts`.
- The `context` given to `dashboardQueries` must equal the one given to `<Dashboard>`. If they
  differ the tile just loads in the browser.
- The server makes a `QueryClient` per request. One shared between requests would show one
  user's data to the next.
- The browser's client has `staleTime: 60_000`. Without it every tile fetches again as soon as
  the page hydrates. `hydrate` keeps the time the server fetched at, so a browser whose clock is
  more than a minute ahead of the server's fetches again anyway.
- A query that fails on the server is left out: its tile says Loading in the HTML and the
  browser asks again. To log it, use `queryClient.fetchQuery(query).catch(console.error)` in
  place of `prefetchQuery`.
- The form tile has no data, so it still says Loading in the HTML. The chart is drawn once the
  page hydrates; its numbers are in the HTML as a table for screen readers.
- The page waits for the slowest query. To leave one out, filter the list by `dataSourceId`.

## In your own app

Each stand-in maps to something your app already has:

- `shared/session.ts`: your session and user lookup.
- `shared/sales.ts`: your database or API.
- `server/data-sources.ts`: the same queries your route handlers run, called directly.
- `shared/dashboard-store.ts`: a table with one row per user, team or customer.
- `app/api/` and `app/save-dashboard.ts`: the route handlers and server actions you already
  have.
- `app/globals.css`: your own styles, which the dashboard picks up.
- `next.config.ts`: drop the `ignoreIssue` entry with `shared/dashboard-store.ts`.

## Before you copy this into a real app

This is an example, not a starter kit for production. It leaves these out:

- Sign-in. There is one hard-coded user, chosen by an environment variable.
- A dashboard per user. There is one for everyone, in a file, and the last save wins. The file
  is at most 256 kB; a save that would make it larger is refused. Next.js caps a server action's
  body at 1 MB.
- A database. Logged sales are kept in memory.
- CSRF protection for the sales route. Next.js rejects a server action whose `Origin` doesn't
  match the host. The sales route only accepts JSON; with cookie sessions it needs CSRF
  protection of its own.
- Rate limiting, HTTPS, and security headers beyond `nosniff`. A real app sets a
  Content-Security-Policy in `next.config.ts` or at its proxy.
- A check of the `Host` header. `next start` answers whatever name it is reached by, and the
  `Origin` check on a server action compares against that same header, or against
  `X-Forwarded-Host` when the request has one. A real app accepts only its own name.

## The other examples

`../vite` is the same dashboard as a Vite single-page app, `../tanstack-start` is it on
TanStack Start and `../react-router` is it on React Router. `shared/` is identical in all four,
and so are the three files in `client/` other than `dashboard.tsx`, which the Vite example keeps
in `src/`. `../tanstack-start` fetches the tiles' data on the server too; `../vite` and
`../react-router` load it in the browser.
