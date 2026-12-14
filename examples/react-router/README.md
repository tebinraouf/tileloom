# tileloom example: React Router

A React Router 7 app in framework mode showing a tileloom dashboard the way a real app would use
it: a route loader gets the saved dashboard, the tiles get their data from resource routes, and
Save is the route's action. The signed-in user decides what the page shows and may do. Everything
in it is made up: a coffee-shop chain with two stores and three months of generated sales.

## Run it

```sh
npx degit tebinraouf/tileloom/examples/react-router my-dashboard
cd my-dashboard
npm install
npm run dev
```

Open http://127.0.0.1:3000. You need Node 22.12 or newer.

`npm run build` and `npm start` run the production build on the same address. The build prints
Vite's warning about a chunk larger than 500 kB (the ECharts file the charts download when they
first draw; see [What your app downloads](../../README.md#what-your-app-downloads)), React
Router's notes about flags for version 8, and several lines saying the `envFile` option is
deprecated, which come from React Router's Vite plugin. All three are expected.

The app reads these environment variables:

- `PORT`: the port `npm start` listens on. The default is 3000. In development use
  `npm run dev -- --port 3001`.
- `HOST`: the address `npm start` listens on. The default is 127.0.0.1, this machine only,
  because the example has no sign-in.
- `DASHBOARD_FILE`: where the dashboard is saved. The default is `data/dashboard.json`.
- `DEMO_USER`: `manager` (the default) or `viewer`.

`DASHBOARD_FILE` and `DEMO_USER` work with `npm run dev` too.

`.react-router/` holds the route types React Router generates. `npm run dev` and `npm run build`
write it; until then an editor shows the `./+types/…` imports as missing.

If the page says it couldn't load the dashboard, the terminal says why; a `DEMO_USER` that isn't
`manager` or `viewer` is one reason. `npm run dev` also sends an error's message and stack to
the browser, to help with debugging. `npm start` sends only "Unexpected Server Error", because
`server.js` sets `NODE_ENV` to `production` when you haven't set it. Run
`NODE_ENV=development npm start` and a loader's error reaches the browser with its stack again.

## What to try

1. Change **Category** or **Period** above the tiles. Each tile asks the server again with the
   new values.
2. Log a sale in the form tile. Revenue, Items sold per day and Top products fetch again. The
   sale lands on 30 November 2026, the last day of the sample data, and is forgotten when the
   server restarts.
3. Press **Edit**, move a tile or add a widget, and **Save**. The dashboard is written to
   `data/dashboard.json` and is still there after a reload or a restart. Delete the file to get
   the starter dashboard back.
4. Stop the server and start it as someone who may only look: `DEMO_USER=viewer npm run dev`.
   The Edit button is gone, the form says the account can't use it, and the server refuses a
   save or a sale from that user even if the request is sent by hand.

## How it fits together

What React Router serves (`app/`):

- `routes.ts` lists every address the app answers.
- `root.tsx` has the `<html>` element, the title and the two stylesheets, tileloom's first. It
  also has the page for an address that doesn't exist.
- `app.css` is the page's own styling.
- `routes/home.tsx` is the page. Its `loader` reads the saved dashboard, its `action` saves, and
  it renders `<StoreDashboard>`.
- `routes/api/http.ts` isn't a route. It reads request bodies and writes responses for the
  routes.
- `routes/api/revenue.ts`, `items-per-day.ts` and `top-products.ts` each answer one `GET`.
- `routes/api/sales.ts` answers the `POST` that logs a sale.
- `routes/api/not-found.ts` answers any other address at or under `/api` with a JSON 404.

What runs in the browser (`client/`):

- `dashboard.tsx` renders `<Dashboard>` and has its save callback.
- `data-sources.ts` has the three data sources. Each calls one resource route.
- `actions.ts` has the "Log a sale" action behind the form tile.
- `api.ts` is a small `fetch` wrapper for the server's JSON.

Shared by every example (`shared/`):

- `catalog.ts` has the stores, the products and the schemas the page and the server both use.
- `starter-dashboard.ts` is the dashboard shown until someone saves one.
- `session.ts` says who is signed in and what they may do.
- `sales.ts` generates the sample sales and keeps the logged ones.
- `dashboard-store.ts` reads and writes the saved dashboard, a JSON file.
- `handlers.ts` is what each endpoint does: check the user, check the input, answer.

`server.js` serves the build.

The `/` route's `loader` is in `app/routes/home.tsx`. On the first request it runs on the server
and the page arrives rendered: tile frames showing Loading, then the data is fetched in the
browser. The loader's result is plain JSON; data sources, actions and `onSave` are functions, so
they are defined in `client/`.

A data source is your code calling your API. Each one here fetches from a resource route, a
route module with a `loader` and no component, and turns the server's answer into a scalar, a
series or a table. tileloom passes the params, which come from the page's context and the
filters, and an abort signal. They are not route loaders: a tile fetches when its filters
change, on its own schedule, with tileloom's abort signal.

`onSave` submits the dashboard to the page's `action` with a fetcher. An action is an endpoint
anyone can call with any body, so it asks the server who is signed in, reads at most 256 kB of
JSON, and runs tileloom's `loadDashboard` before anything is written. It returns a status instead
of throwing. React Router hands the action the request with its body unread, so the action
checks permission before it reads anything and stops reading at the limit. The file is checked
with `loadDashboard` again each time it is read.

`onSave` must return a promise that rejects when the save fails; that is how tileloom knows to
keep the user's changes. A fetcher has no such promise, so `client/dashboard.tsx` settles one in
an effect when the fetcher is idle again. Don't read `fetcher.data` straight after
`await fetcher.submit()`: React may not have rendered the answer yet, and what you read is the
answer to the save before.

In React Router an action that throws, or a request that never arrives, shows the route's
`ErrorBoundary` in place of the page. For a dashboard being edited that would throw the edits
away. `clientAction` catches both and returns them as a failed save, and `shouldRevalidate` runs
the loader again only after a save that worked.

After a save React Router runs the loader again, and the page shows what it returned. The page
keeps no copy of its own.

React Router also serves a loader and an action at a data address (`/_root.data`,
`/api/stores/harbor/revenue.data`). They run the same checks. At its data address a resource
route's answer is in React Router's own encoding, as `text/x-script`, and without the `no-store`
and `nosniff` headers the route set.

tileloom's actions (`client/actions.ts`, the form tile) and React Router's actions share a word
and nothing else.

The signed-in user decides three things: the `context` (`{ storeId }`, the user's store),
`canEdit`, and which actions the page registers. The loader passes the session to the page, and
the page uses it only to decide what to show. The server checks again on every request, because
a request doesn't have to come from the page.

## In your own app

Each stand-in maps to something your app already has:

- `shared/session.ts`: your session and user lookup. In React Router that is usually a session
  cookie read from the `request` in each loader and action.
- `shared/sales.ts`: your database or API.
- `shared/dashboard-store.ts`: a table with one row per user, team or customer.
- `app/routes/api/` and the `loader` and `action` in `app/routes/home.tsx`: the routes you
  already have.
- `app/app.css`: your own styles, which the dashboard picks up.
- `server.js`: your host. If you deploy with `react-router-serve` or an adapter, drop it; note
  that `react-router-serve` listens on every address unless `HOST` is set. If you keep a server
  of your own, keep its `NODE_ENV` line and its error handler.

## Before you copy this into a real app

This is an example, not a starter kit for production. It leaves these out:

- Sign-in. There is one hard-coded user, chosen by an environment variable.
- A dashboard per user. There is one for everyone, in a file, and the last save wins. The file
  is at most 256 kB; a save that would make it larger is refused, and the action stops reading a
  body at that size.
- A database. Logged sales are kept in memory.
- CSRF protection for the sales route. React Router refuses an action on a page whose `Origin`
  isn't the app's own, which covers Save. Resource routes aren't covered. The sales route only
  accepts JSON; with cookie sessions it needs a check of its own.
- Rate limiting, HTTPS, and security headers beyond `nosniff` on the API's answers. A real app
  sets a Content-Security-Policy at its proxy or host.
- A check of the `Host` header. The server answers whatever name it is reached by; a real app
  accepts only its own.
- Widget data on the first response. The tiles are server-rendered as frames and load their
  data in the browser.

## The other examples

`../vite` is the same dashboard as a Vite single-page app, `../next` is it on the Next.js App
Router and `../tanstack-start` is it on TanStack Start. `shared/` is identical in all four, and
so are the three files in `client/` other than `dashboard.tsx`, which the Vite example keeps in
`src/`.
