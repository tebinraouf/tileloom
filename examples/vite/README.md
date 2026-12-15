# tileloom example: Vite

A Vite single-page app with a small Node server, showing a tileloom dashboard the way a real app
would use it: the data comes from the server, the dashboard is saved through the server, and the
signed-in user decides what the page shows and may do. Everything in it is made up: a coffee-shop
chain with two stores and three months of generated sales.

## Run it

```sh
npx degit tebinraouf/tileloom/examples/vite my-dashboard
cd my-dashboard
npm install
npm run dev
```

Open the address Vite prints. You need Node 22.18 or newer.

`npm run build` and `npm start` run the production build on http://127.0.0.1:3000. The build
prints Vite's warning about chunks larger than 500 kB, for two files: the app's main file (React,
tileloom, the libraries it uses and the example's own code) and the ECharts file that the line
chart downloads when it first draws. Both are expected.
[What your app downloads](../../README.md#what-your-app-downloads) says what is in them.

`vite preview` serves the built page without the server, so the page says the server isn't
running. Use `npm start`.

`npm start` reads these environment variables:

- `PORT`: the port to listen on. The default is 3000.
- `HOST`: the address to listen on. The default is 127.0.0.1, this machine only, because the
  example has no sign-in.
- `DASHBOARD_FILE`: where the dashboard is saved. The default is `data/dashboard.json`.
- `DEMO_USER`: `manager` (the default) or `viewer`.

`DASHBOARD_FILE` and `DEMO_USER` work with `npm run dev` too.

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

The page (`src/`):

- `main.tsx` mounts the app and imports tileloom's stylesheet.
- `App.tsx` loads the session and the saved dashboard, then renders `<Dashboard>`.
- `data-sources.ts` has the three data sources. Each calls one endpoint.
- `actions.ts` has the "Log a sale" action behind the form tile.
- `api.ts` is a small `fetch` wrapper for the server's JSON.
- `index.css` is the page's own styling.

The server (`server/`):

- `api.ts` routes requests under `/api/`, reads request bodies and writes responses.
- `main.ts` is the production server: the built page from `dist/` plus the API.

Shared by every example (`shared/`):

- `catalog.ts` has the stores, the products and the schemas the page and the server both use.
- `starter-dashboard.ts` is the dashboard shown until someone saves one.
- `session.ts` says who is signed in and what they may do.
- `sales.ts` generates the sample sales and keeps the logged ones.
- `dashboard-store.ts` reads and writes the saved dashboard, a JSON file.
- `handlers.ts` is what each endpoint does: check the user, check the input, answer.

A data source is your code calling your API. Each one here fetches from
`/api/stores/:storeId/...` and turns the server's answer into a scalar, a series or a table.
tileloom passes the params, which come from the page's context and the filters, and an abort
signal.

`onSave` sends the dashboard JSON to `PUT /api/dashboard`. The server runs tileloom's
`loadDashboard` on it before writing the file, and again each time it reads the file, so a file
that was damaged, or edited by hand into something invalid, never reaches the page.

The signed-in user decides three things: the `context` (`{ storeId }`, the user's store),
`canEdit`, and which actions the page registers. The page gets them from `GET /api/session` and
uses them only to decide what to show. The server checks each one again on every request,
because a request doesn't have to come from the page.

In development the API runs inside Vite's dev server (see `vite.config.ts`), so there is one
process and one port.

## In your own app

Each stand-in maps to something your app already has:

- `shared/session.ts`: your session and user lookup.
- `shared/sales.ts`: your database or API.
- `shared/dashboard-store.ts`: a table with one row per user, team or customer.
- `server/`: the server or framework you already have.
- `src/index.css`: your own styles, which the dashboard picks up.

## Before you copy this into a real app

This is an example, not a starter kit for production. It leaves these out:

- Sign-in. There is one hard-coded user, chosen by an environment variable.
- A dashboard per user. There is one for everyone, in a file, and the last save wins. The file
  is at most 256 kB; a save that would make it larger is refused.
- A database. Logged sales are kept in memory.
- CSRF protection. There is no cookie session to protect yet; the comment in `server/api.ts`
  says where it goes.
- Rate limiting, HTTPS, and security headers beyond `nosniff`. A real app sets a
  Content-Security-Policy at its proxy or framework.
- A check of the `Host` header. The production server answers whatever name it is reached by; a
  real app accepts only its own.
- A server of its own in development. The API runs inside Vite's dev server.

## The other examples

The same dashboard on the Next.js App Router is in `../next`, on TanStack Start in
`../tanstack-start`, and on React Router in `../react-router`. The `shared/` folder is identical
in all four.
