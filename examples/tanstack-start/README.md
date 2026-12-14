# tileloom example: TanStack Start

A TanStack Start app showing a tileloom dashboard the way a real app would use it: a route loader
gets the saved dashboard and the tiles' data from a server function, so the first response
already shows the numbers; after that the tiles get their data from server routes, and Save is a
server function. The signed-in user decides what the page shows and may do. Everything
in it is made up: a coffee-shop chain with two stores and three months of generated sales.

## Run it

```sh
npx degit tebinraouf/tileloom/examples/tanstack-start my-dashboard
cd my-dashboard
npm install
npm run dev
```

Open http://127.0.0.1:3000. You need Node 22.12 or newer.

`npm run build` and `npm start` run the production build on the same address. The build prints
Vite's warning about a chunk larger than 500 kB, and it is expected. The file it names,
`echarts-line`, is ECharts, which the browser downloads only when the line chart draws. The
dashboard page starts with two large files: about 355 kB of React and TanStack Start, and
about 300 kB for the page's route, with tileloom and Zod. Its form tile adds about 67 kB.

The app reads these environment variables:

- `PORT`: the port `npm start` listens on. The default is 3000. In development use
  `npm run dev -- --port 3001`.
- `DASHBOARD_FILE`: where the dashboard is saved. The default is `data/dashboard.json`.
- `DEMO_USER`: `manager` (the default) or `viewer`.

`DASHBOARD_FILE` and `DEMO_USER` work with `npm run dev` too.

`npm start` serves the build with srvx, which listens on every address unless told otherwise.
The script passes `--host 127.0.0.1`, this machine only, because the example has no sign-in. To
listen elsewhere: `npm start -- --host 0.0.0.0`.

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

What TanStack Start serves (`src/`):

- `router.tsx` creates the router. TanStack Start calls it for every request on the server and
  once in the browser.
- `start.ts` adds the CSRF middleware for server functions.
- `routeTree.gen.ts` is written by TanStack Start; don't edit it.
- `styles.css` is the page's own styling.
- `dashboard.functions.ts` has the two server functions: `loadPage`, which also fetches the
  tiles' data, and `saveDashboard`.
- `routes/__root.tsx` has the `<html>` element, the title and the two stylesheets, tileloom's
  first. It also has the page for an address that doesn't exist.
- `routes/index.tsx` is the page. Its loader calls `loadPage`, and it renders
  `<StoreDashboard>`.
- `routes/api/-http.ts` isn't a route. It reads request bodies and writes responses for the
  routes.
- `routes/api/stores/$storeId/revenue.ts`, `items-per-day.ts` and `top-products.ts` each answer
  one `GET`.
- `routes/api/stores/$storeId/sales.ts` answers the `POST` that logs a sale.
- `routes/api/$.ts` answers any other address at or under `/api` with a JSON 404.

What runs in the browser (`client/`):

- `dashboard.tsx` renders `<Dashboard>`, has its save callback and holds the page's
  `QueryClient`.
- `data-sources.ts` has the three data sources. Each calls one server route.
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

The `/` route's `loader` calls `loadPage`, a server function in `src/dashboard.functions.ts`. On
the first request it runs on the server and the page arrives rendered, with the tiles' data in
it. The loader's result is plain JSON; data sources, actions and `onSave` are functions, so they
are defined in `client/`.

A data source is your code calling your API. Each one here fetches from a server route under
`src/routes/api/stores/$storeId/` and turns the server's answer into a scalar, a series or a
table. tileloom passes the params, which come from the page's context and the filters, and an
abort signal.

`onSave` calls `saveDashboard`, the other server function. A server function is an endpoint,
`/_serverFn/…`, that anyone can call with any argument, so the argument's type is `unknown`, the
function asks the server who is signed in, and tileloom's `loadDashboard` checks the input before
anything is written. It returns a status instead of throwing; the page turns a refusal into a
rejected promise, which is how tileloom knows to keep the user's changes. The file is checked
with `loadDashboard` again each time it is read.

After a save the page keeps the saved dashboard in state. If other routes show it, call
`router.invalidate()` after the save as well.

`src/start.ts` adds TanStack Start's CSRF middleware for server functions: a call that doesn't
come from a page of this origin is refused with 403. That includes `curl` without an `Origin`
header. TanStack Start adds the same middleware by itself as long as an app has no
`src/start.ts`; the example writes it out so the check is in view.

A thrown error's message is sent to the browser and isn't logged, so both functions catch what
goes wrong and log it. `loadPage` then throws a fixed sentence, and `saveDashboard` returns
the status 500 with one.

tileloom's actions (`client/actions.ts`, the form tile) and TanStack Start's server functions
share nothing but being called from the page.

The signed-in user decides three things: the `context` (`{ storeId }`, the user's store),
`canEdit`, and which actions the page registers. The loader passes the session to the page, and
the page uses it only to decide what to show. The server checks again on every request, because
a request doesn't have to come from the page.

## Data on the first response

`loadPage` asks tileloom which requests the saved dashboard makes (`dashboardQueries` from
`@tileloom/core/queries`), runs them into a new TanStack `QueryClient`, and returns each result
with its query key. `client/dashboard.tsx` creates its own `QueryClient` and puts each pair in
with `setQueryData`. The pairs stand in for TanStack Query's `dehydrate()` and `hydrate()`: a
server function's types refuse `dehydrate()`'s output, which has fields typed `unknown`.

- The server's data sources (`server/data-sources.ts`) don't call this app over HTTP. They call
  the functions the server routes call, with the user from the session, so the same checks
  run. They must have the same ids and return the same results as `client/data-sources.ts`.
- The `context` given to `dashboardQueries` must equal the one given to `<Dashboard>`. If they
  differ the tile just loads in the browser.
- The server makes a `QueryClient` per request. One shared between requests would show one
  user's data to the next.
- The browser's client has `staleTime: 60_000`. Without it every tile fetches again as soon as
  the page hydrates.
- A query that fails on the server is left out: its tile says Loading in the HTML and the
  browser asks again. To log it, use `queryClient.fetchQuery(query).catch(console.error)` in
  place of `prefetchQuery`.
- The form tile has no data, so it still says Loading in the HTML. The chart is drawn once the
  page hydrates; its numbers are in the HTML as a table for screen readers.
- The page waits for the slowest query. To leave one out, filter the list by `dataSourceId`.
- The page is sent with `Cache-Control: private, no-store` (`src/routes/index.tsx`), because its
  HTML holds this user's numbers. `loadPage` sets the same header itself, because on a later
  navigation the browser gets the numbers from `/_serverFn/…`, an address every user shares.

## In your own app

Each stand-in maps to something your app already has:

- `shared/session.ts`: your session and user lookup. In TanStack Start that is usually a
  middleware that puts the user in the context.
- `shared/sales.ts`: your database or API.
- `server/data-sources.ts`: the same queries your server routes run, called directly.
- `shared/dashboard-store.ts`: a table with one row per user, team or customer.
- `src/routes/api/` and `src/dashboard.functions.ts`: the server routes and server functions you
  already have.
- `src/styles.css`: your own styles, which the dashboard picks up.
- The `start` script: your host. srvx is the smallest way to put the build on Node. For a
  platform, follow TanStack Start's hosting guide and drop it.

## Before you copy this into a real app

This is an example, not a starter kit for production. It leaves these out:

- Sign-in. There is one hard-coded user, chosen by an environment variable.
- A dashboard per user. There is one for everyone, in a file, and the last save wins. The file
  is at most 256 kB; a save that would make it larger is refused. The example sets no limit on
  the size of a server function's request; put one at your proxy.
- A database. Logged sales are kept in memory.
- CSRF protection for the sales route. The middleware in `src/start.ts` covers server functions
  only. The sales route only accepts JSON; with cookie sessions, widen the middleware's filter
  to cover it.
- Rate limiting, HTTPS, and security headers beyond `nosniff` on the API's answers. A real app
  sets a Content-Security-Policy at its proxy or host.
- A check of the `Host` header. The server answers whatever name it is reached by; a real app
  accepts only its own.

## The other examples

`../vite` is the same dashboard as a Vite single-page app, `../next` is it on the Next.js App
Router and `../react-router` is it on React Router. `shared/` is identical in all four, and so
are the three files in `client/` other than `dashboard.tsx`, which the Vite example keeps in
`src/`. `../next` fetches the tiles' data on the server too; `../vite` and `../react-router`
load it in the browser.
