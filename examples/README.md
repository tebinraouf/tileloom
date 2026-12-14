# Examples

Each folder here is a complete app that uses tileloom the way a real one would: a server, a
signed-in user and a saved dashboard. They are all the same dashboard, a made-up coffee-shop
chain, so you can compare how each framework does it. An example installs tileloom from npm and
isn't part of this repository's pnpm workspace, so you can copy one folder and run it by itself.

- [`vite`](vite/): a Vite single-page app with a small Node server.
  `npx degit tebinraouf/tileloom/examples/vite my-dashboard`
- [`next`](next/): the Next.js App Router. A server component loads the dashboard and the
  tiles' data, route handlers serve the data after that, and a server action saves.
  `npx degit tebinraouf/tileloom/examples/next my-dashboard`
- [`tanstack-start`](tanstack-start/): TanStack Start. A route loader gets the dashboard and the
  tiles' data from a server function, server routes serve the data after that, and a server
  function saves.
  `npx degit tebinraouf/tileloom/examples/tanstack-start my-dashboard`
- [`react-router`](react-router/): React Router 7 in framework mode. A route loader gets the
  dashboard, resource routes serve the data, and the route's action saves.
  `npx degit tebinraouf/tileloom/examples/react-router my-dashboard`

## For contributors

A folder under `examples/` is an example when it has a `package.json` and its name doesn't start
with `.` or `_`. Every example keeps to this contract:

1. It has a `README.md` and `"private": true`.
2. It has a `build` script, which also type-checks, and a `start` script, which serves the built
   app.
3. `start` reads `PORT`, `DASHBOARD_FILE` (where the dashboard is saved) and `DEMO_USER`
   (`manager` or `viewer`), and listens on 127.0.0.1 unless told otherwise: through `HOST` where
   the example has its own server (`vite`, `react-router`), through the framework's flag where
   it doesn't (`next`: `npm start -- --hostname …`; `tanstack-start`: `npm start -- --host …`).
4. It depends on each `@tileloom/*` package it uses with a range written `>=A.B.C <1`, the same
   for each, where A.B.C is no newer than the version in `packages/`. Raise A.B.C in the change
   that starts using a newer API. No `workspace:`, `file:` or `link:` dependencies, and no
   committed lockfile.
5. Its `shared/` folder is the same, byte for byte, as every other example's. Change a file
   there and you copy the change to each example.
6. It serves the shared dashboard and the `/api/stores/…` endpoints, and saves through
   `PUT /api/dashboard` or its framework's own server call, so `scripts/examples/smoke.mjs`
   passes.
7. The root README's Works with table has a row for it. `pnpm check:readme --write` updates the
   versions; a new example also needs an entry in `scripts/check-readme.mjs`.
8. An example that fetches widget data on the server has `@tanstack/react-query` as a direct
   dependency, at an exact version inside the range `@tileloom/react` depends on, and is named
   in `PREFETCHING` in `scripts/examples/test.mjs`. The smoke test then requires the data in the
   server's HTML, no request to `/api/` on the first load, and `private` or `no-store` in the
   `Cache-Control` of the page and of every answer to a GET its scripts make. Any other
   response that carries the user's data, such as a loader's, needs the header too. No example
   may install a second copy of `@tanstack/react-query` or `@tanstack/query-core`.

Two commands check this:

```sh
pnpm check:examples                  # points 1, 2, 4 and 5, by reading files; part of pnpm verify
pnpm build && pnpm test:examples     # installs, builds and drives each example in a browser
```

`pnpm test:examples` packs the three packages from your working tree, copies each example to a
temporary folder, installs the tarballs there with npm, checks that one copy of each
`@tileloom/*` package and of TanStack Query was installed, runs `npm audit` and `npm run build`,
then starts the app, waits until it answers `GET /`, and runs the smoke test in Chromium. It
needs a browser for Playwright: `pnpm exec playwright install chromium`. Pass names to test only
some (`pnpm test:examples vite`), and `--keep` to keep the temporary folder. After the examples
it builds Storybook and measures the widgets' Right to left stories in the same browser
(`scripts/examples/stories.mjs`, decision 195); `pnpm test:examples stories` runs only that. CI
runs it on every push.
