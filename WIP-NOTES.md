# WIP notes: server-fetched widget data in examples/next and examples/tanstack-start

Roadmap item: "Fetch widget data on the server, shown in `examples/next` and
`examples/tanstack-start`, with the smoke-test assertions that the data is in the server's HTML
and that the first load makes no data request (decisions 89, 152)". Unblocked: 0.10.0 is on npm
with `@tileloom/core/queries`.

## Status

- [x] Design spec (below), 2026-12-12
- [x] Engineer round 1 finished 2026-12-12 (deviations: aria-busy is asserted on the element inside the tile, test.mjs runs main() only when executed directly, extra unit test tests/examples-install.test.ts)
- [x] Review round 1, 2026-12-12: CHANGES REQUIRED (rounds used so far: 1 of 3)
- [x] Engineer round 2 finished 2026-12-12: all six findings addressed; new smoke check notForSharedCaches (GET responses of a prefetching example need private or no-store)
- [x] Review round 2, 2026-12-12: PASS (4 non-blocking nits). Squash to main next.

## Reviewer's open findings

Round 1 (security review otherwise clean; `pnpm verify` and `pnpm test:examples` passed for the
reviewer):

1. BLOCKING. `examples/tanstack-start/src/dashboard.functions.ts` (`loadPage`) and
   `examples/tanstack-start/README.md` (the Cache-Control bullet). `loadPage` is a GET server
   function that now returns the user's numbers, and `GET /_serverFn/<id>` answers with no
   `Cache-Control`. The page has `private, no-store`, the server function's response doesn't,
   and its address is the same for every user. Fix: in the handler, before `currentUser()`,
   call `setResponseHeader('Cache-Control', 'private, no-store')` from
   `@tanstack/react-start/server` (the reviewer tried it: builds, and both `/` and
   `/_serverFn/<id>` then send the header). Reword the README bullet and decision 185 to say the
   loader's response is covered too. Optional: a smoke assertion on the header.
2. Nit. `scripts/examples/test.mjs` line 277: `process.argv[1] === fileURLToPath(import.meta.url)`
   is false through a symlinked path, so the script prints nothing and exits 0. Compare against
   `realpathSync(process.argv[1])`, or move `secondCopy` and `PREFETCHING` to a module with no
   side effects.
3. Nit. `examples/*/server/data-sources.ts` line 11: the server's `z.looseObject({ storeId })` is
   looser than the client's schema (e.g. `limit: "3"` is prefetched on the server but rejected by
   the browser's data source). Say so in the comment or match the client's strictness.
4. Nit. `examples/next/README.md` line 95: "passes both" is now three things (user, dashboard,
   data).
5. Nit. Unwrapped prose lines: `examples/next/README.md` lines 5 and 133,
   `examples/tanstack-start/README.md` line 147, `docs/decisions.md` lines 1695 and 1732.
6. Nit. `examples/next/client/dashboard.tsx` lines 33-39: `hydrate` keeps the server's
   `dataUpdatedAt`, so a browser clock more than 60 s ahead of the server refetches at
   hydration. Half a sentence in the README's `staleTime` bullet at most.

---

# Design spec: widget data fetched on the server in `examples/next` and `examples/tanstack-start`

No published-package change is needed. I prototyped both examples against the 0.10.0 tarballs, and they built, type-checked and ran. The repo's working tree is clean, on `main`, with nothing committed.

One finding changes the scope: `shared/sales.ts` has to change in all four examples (section 2.0). Without it the Next.js example loses a logged sale on reload.

## What I saw in the browser today

I built the packages, then installed, built and started both examples from the packed tarballs. I drove them with the pre-installed Playwright, because `pnpm test:examples` can't find a Chromium for the repo's Playwright 1.66 on this machine.

**Before the change, both examples behave the same:**

- The server's HTML has four `<article>` tiles, each with `aria-busy="true"` and the text "Loading". It has no money figure and no product name.
- After hydration the browser makes three data requests:
  - `GET /api/stores/harbor/revenue?category=all&from=2026-11-01&to=2026-11-30`
  - `GET /api/stores/harbor/items-per-day?…` with the same query string
  - `GET /api/stores/harbor/top-products?…&limit=5`
- There are no console errors or warnings.

**With the prototype of this spec, in both examples:**

- The server's HTML has Revenue "$16,993.75 Up +11% vs $15,309.25", the chart's "Chart data" table, and Top products "Flat white 947 …". Those three tiles are `aria-busy="false"`.
- The form tile still says "Loading" in the HTML (decision 149), and the chart's canvas draws after hydration.
- The first load makes zero `/api/` requests and no `/_serverFn/` request, with no console problems.
- Changing Category to Food makes three requests with `category=food`. Changing back to All products within a minute makes none, because the cache is fresh.
- Logging a sale makes the POST and then three refetches; invalidation ignores `staleTime`.
- As `DEMO_USER=viewer` the same data is in the HTML and the form tile says "Your account can't use this form."
- A dashboard with one query the server refuses (`storeId: 'oldtown'`, a 403) shows that tile as "Loading" in the HTML with no error text. The browser then fetches it four times (the usual retries) and shows "Couldn't load this widget. The server answered 403. Try again". The tile next to it was prefetched.

**The finding, in Next.js only.** A page and its route handlers each get their own copy of `shared/sales.ts`, in `next start` and in `next dev`.

- I logged a sale through `POST /api/stores/harbor/sales`. The revenue route then answered 17,025.75, but the server-rendered page still said $16,993.75.
- With prefetching, "What to try" step 2 followed by a reload would make the sale vanish, then reappear a minute later.
- TanStack Start's single server bundle doesn't have the problem.
- Keeping the map on `globalThis` fixed it in the prototype.

## 1. The developer problem

A developer who copies either example gets a page whose tiles all say "Loading" and then make three requests, although the server already knew the user and the dashboard. `@tileloom/core/queries` (0.10.0) fixes that, but the root README only has two generic snippets. They don't show:

- where the server's data sources come from without the server calling its own HTTP API;
- how the signed-in user reaches them;
- where the `QueryClient` lives in each framework;
- what TanStack Start will and won't serialize.

The examples should show the whole pattern in files a developer can copy.

## 2. Files

### 2.0 `shared/sales.ts` in all four examples (byte-identical, per contract point 5)

Replace the `logged` declaration and its comment. Nothing else in `shared/` changes, and vite and react-router behave as before.

```ts
// Sales logged with the form tile, added to the last day. They live in memory and are gone when
// the server restarts. The key is `store:product`, so there are 12 entries at most. The map is
// kept on `globalThis` because a framework may load this file more than once in one process:
// Next.js gives a page and its route handlers a copy each, and the page would miss a sale that
// a route logged. A real app's database doesn't have this problem.
const memory = globalThis as { tileloomExampleSales?: Map<string, number> };
const logged = (memory.tileloomExampleSales ??= new Map<string, number>());
```

### 2.1 `server/data-sources.ts`: new, identical in both examples

It sits in a new top-level `server/` folder next to `client/`. It makes no HTTP round trip: each source calls the function its route calls in `shared/handlers.ts`, as the user passed in. The same store check and filter validation run as for a browser request.

```ts
import { defineDataSource } from '@tileloom/core';
import * as z from 'zod';
import { getItemsPerDay, getRevenue, getTopProducts, type ApiResult } from '../shared/handlers.ts';
import type { User } from '../shared/session.ts';

// The server's side of client/data-sources.ts: the same three ids and the same results, without
// a request. Each calls the function its route calls, as the signed-in user, so the same checks
// run. Keep the two files in step: tileloom matches them by id and params.

// Only the store is named here. The handler checks it, and the filters, for this user.
const params = z.looseObject({ storeId: z.string() });

/** What a 200 carried. Anything else is thrown, and that tile loads in the browser instead. */
function body<T>(result: ApiResult): T {
  if (result.status !== 200) throw new Error(`The server answered ${result.status}.`);
  return result.body as T;
}

/** The data sources for one request. `user` comes from the session, never from the request. */
export function serverDataSources(user: User) {
  const revenue = defineDataSource({
    id: 'revenue',
    name: 'Revenue',
    returns: 'scalar',
    paramsSchema: params,
    async query({ storeId, ...filters }) {
      const { total, previousTotal } = body<{ total: number; previousTotal?: number }>(
        getRevenue(user, storeId, filters),
      );
      return { value: total, previous: previousTotal, unit: 'USD' };
    },
  });
  // itemsPerDay ('items-per-day', 'series', getItemsPerDay) and topProducts ('top-products',
  // 'table', getTopProducts) follow the same form, with the result mapping copied from
  // client/data-sources.ts. Both use `params`; `limit` passes through in `filters`.
  return [revenue, itemsPerDay, topProducts];
}
```

- **Why a factory taking `user`:** it makes "per request, as this user" visible at the call site.
- **Why `@tileloom/core`:** `@tileloom/react` is a client module, so a server file can't call its `defineDataSource`.
- **Why not reuse `client/data-sources.ts`:** it imports `@tileloom/react`, and it must stay byte-identical with vite and react-router. The mapping of about 25 lines is written twice, and the README says so.
- **Next.js needs no `server-only` package:** a client import of this file fails the build on `node:fs`, through `shared/dashboard-store.ts`.

### 2.2 `examples/next`

**`package.json`**

- The three `@tileloom/*` ranges become `>=0.10.0 <1`.
- Add `"@tanstack/react-query": "5.108.7"` to `dependencies`. It is exact, the newest on npm, and inside `@tileloom/react`'s `^5.108.7`.

**`app/page.tsx`**: the numbered steps become four, with the `QueryClient` created inside `Page()` per request.

```tsx
import { dehydrate, QueryClient } from '@tanstack/react-query';
import { dashboardQueries } from '@tileloom/core/queries';
// …existing imports, plus:
import { serverDataSources } from '@/server/data-sources.ts';

export default async function Page() {
  await connection(); // unchanged, with its comment
  // 1. Who is signed in. The server decides; the browser is only told.
  const user = currentUser();
  const session = sessionFor(user);
  // 2. The saved dashboard, already checked with tileloom's `loadDashboard`.
  const saved = await readDashboard();
  // 3. The tiles' data. A new QueryClient for every request: what it holds is this user's.
  const queryClient = new QueryClient();
  const queries = dashboardQueries(saved.dashboard, {
    dataSources: serverDataSources(user),
    // The same context client/dashboard.tsx gives <Dashboard>, or the keys don't match.
    context: { storeId: session.user.storeId },
  });
  // A query that fails is left out, and its tile loads in the browser instead.
  await Promise.all(queries.map((query) => queryClient.prefetchQuery(query)));
  return (
    …
      {/* 4. Render. Everything passed here is plain JSON, so it can cross to the browser. */}
      <StoreDashboard saved={saved} session={session} prefetched={dehydrate(queryClient)} />
```

**`client/dashboard.tsx`**

- Import `hydrate, QueryClient, type DehydratedState` from `@tanstack/react-query`.
- Add this to `Props`:

```tsx
/** From the server component: the tiles' data, fetched on the server for this request. */
prefetched: DehydratedState;
```

- Add this as the first statement in the component:

```tsx
// One QueryClient for the life of the page, made here and not at the top of the file: this
// component also renders on the server, once per request, and a client shared between requests
// would show one user's data to the next.
const [queryClient] = useState(() => {
  // What came with the page counts as fresh for a minute. Without a staleTime every tile would
  // fetch again as soon as the page hydrates.
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
  hydrate(client, prefetched);
  return client;
});
```

- Pass `queryClient={queryClient}` to `<Dashboard>`.
- No other file changes: routes, `save-dashboard.ts`, `next.config.ts` and `tsconfig.json` stay as they are (the tsconfig already includes `**/*.ts`).

**`README.md`**

- Intro sentence: "…a server component loads the saved dashboard **and the tiles' data, so the first response already shows the numbers**; after that the tiles get their data from route handlers, and Save is a server action."
- "What to try" step 1, append: "Change it back within a minute and nothing is asked: the browser keeps each answer for 60 seconds."
- A new step, placed before step 1: "Open the page's source (View Source). Revenue and Top products are in the HTML, and the Network tab shows no request to `/api/stores/` on the first load."
- "How it fits together", `app/` list: "`page.tsx` is a server component. It reads the user and the saved dashboard, fetches the tiles' data and renders `<StoreDashboard>`."
- A new list after the `client/` list: "What runs only on the server (`server/`):" with "`data-sources.ts` has the same three data sources for the server. Each calls a function in `shared/handlers.ts` directly, as the signed-in user."
- `client/` list: "`dashboard.tsx` … renders `<Dashboard>`, has its save callback and holds the page's `QueryClient`."
- Replace the sentence "`<Dashboard>` is rendered on the server once, as tile frames showing Loading; the data is fetched in the browser." with a new section:

  > ## Data on the first response
  >
  > `app/page.tsx` asks tileloom which requests the saved dashboard makes (`dashboardQueries` from `@tileloom/core/queries`), runs them on the server into a new TanStack `QueryClient`, and passes `dehydrate(queryClient)` to the client component. `client/dashboard.tsx` creates its own `QueryClient`, calls `hydrate`, and gives it to `<Dashboard queryClient>`. The tiles are in the HTML with their data, and the browser makes no data request until something changes.
  >
  > - The server's data sources (`server/data-sources.ts`) don't call this app over HTTP. They call the functions the route handlers call, with the user from the session, so the same checks run. They must have the same ids and return the same results as `client/data-sources.ts`.
  > - The `context` given to `dashboardQueries` must equal the one given to `<Dashboard>`. If they differ the tile just loads in the browser.
  > - The server makes a `QueryClient` per request. One shared between requests would show one user's data to the next.
  > - The browser's client has `staleTime: 60_000`. Without it every tile fetches again as soon as the page hydrates.
  > - A query that fails on the server is left out: its tile says Loading in the HTML and the browser asks again. To log it, use `queryClient.fetchQuery(query).catch(console.error)` in place of `prefetchQuery`.
  > - The form tile has no data, so it still says Loading in the HTML. The chart is drawn once the page hydrates; its numbers are in the HTML as a table for screen readers.
  > - The page waits for the slowest query. To leave one out, filter the list by `dataSourceId`.

- "In your own app", add: "`server/data-sources.ts`: the same queries your route handlers run, called directly."
- "The other examples", last sentence becomes: "…`../tanstack-start` fetches the tiles' data on the server too; `../vite` and `../react-router` load it in the browser."

### 2.3 `examples/tanstack-start`

**`package.json`**

- The same two changes as Next.js: ranges `>=0.10.0 <1`, and `"@tanstack/react-query": "5.108.7"`.

**`tsconfig.json`**

- `"include": ["src", "client", "server", "shared", "vite.config.ts"]`.

**`src/dashboard.functions.ts`**

- New imports: `QueryClient` from `@tanstack/react-query`, `type JsonValue, type ShapedResult` from `@tileloom/core`, `dashboardQueries` from `@tileloom/core/queries`, and `serverDataSources`.
- Add this type:

```ts
/**
 * The tiles' data as pairs of a query key and its result. TanStack Query's own `dehydrate()`
 * output has fields typed `unknown`, which a server function's types refuse.
 */
export type Prefetched = { queryKey: JsonValue[]; data: ShapedResult }[];
```

- Inside `loadPage`'s existing `try`:

```ts
const user = currentUser();
const session = sessionFor(user);
const saved = await readDashboard();
// 3. The tiles' data. A new QueryClient for every call: what it holds is this user's.
const queryClient = new QueryClient();
const queries = dashboardQueries(saved.dashboard, {
  dataSources: serverDataSources(user),
  // The same context client/dashboard.tsx gives <Dashboard>, or the keys don't match.
  context: { storeId: session.user.storeId },
});
// A query that fails is left out, and its tile loads in the browser instead.
await Promise.all(queries.map((query) => queryClient.prefetchQuery(query)));
const prefetched: Prefetched = queries.flatMap(({ queryKey }) => {
  const data = queryClient.getQueryData<ShapedResult>(queryKey);
  // The key is JSON already: dashboardQueries leaves out one that JSON can't hold.
  return data === undefined ? [] : [{ queryKey: [...queryKey] as JsonValue[], data }];
});
return { session, saved, prefetched };
```

- This compiled under the example's `vite build && tsc --noEmit`.
- The client bundle held no server code.

**`src/routes/index.tsx`**

- Read `prefetched` from `Route.useLoaderData()` and pass it to `<StoreDashboard prefetched={prefetched} />`.
- Add one route option, with a comment: `headers: () => ({ 'Cache-Control': 'private, no-store' })`. Comment: "The HTML holds this user's numbers, so no shared cache may keep it."
- Why: Start sends no `Cache-Control` on the page today, whereas Next.js already sends `private, no-cache, no-store`. I verified the option produces the header on 1.170.1.
- If the reviewer wants the smallest diff, this line is the one optional part; the README bullet below would then say it is left out.

**`client/dashboard.tsx`**

- Import `QueryClient` from `@tanstack/react-query`, and `type Prefetched` alongside `saveDashboard`.
- Add this to `Props`:

```tsx
/** From the route's loader: the tiles' data, fetched on the server. */
prefetched: Prefetched;
```

- Add the same `useState` block as Next.js, with the same two comments, but with this in place of `hydrate`:

```tsx
for (const { queryKey, data } of prefetched) client.setQueryData(queryKey, data);
```

- Pass `queryClient={queryClient}` to `<Dashboard>`.

**`README.md`**

- Intro: "…a route loader gets the saved dashboard **and the tiles' data** from a server function, **so the first response already shows the numbers**; after that the tiles get their data from server routes…"
- The same two "What to try" edits as Next.js.
- `src/` list: "`dashboard.functions.ts` has the two server functions: `loadPage`, which also fetches the tiles' data, and `saveDashboard`."
- The new `server/` list, and the same `client/dashboard.tsx` line as Next.js.
- Replace "…the page arrives rendered: tile frames showing Loading, then the data is fetched in the browser." with "…the page arrives rendered, with the tiles' data in it."
- Add the section **"## Data on the first response"** with the same bullets as Next.js and this first paragraph:

  > `loadPage` asks tileloom which requests the saved dashboard makes (`dashboardQueries` from `@tileloom/core/queries`), runs them into a new TanStack `QueryClient`, and returns each result with its query key. `client/dashboard.tsx` creates its own `QueryClient` and puts each pair in with `setQueryData`. The pairs stand in for TanStack Query's `dehydrate()` and `hydrate()`: a server function's types refuse `dehydrate()`'s output, which has fields typed `unknown`.

- Add one more bullet: "The page is sent with `Cache-Control: private, no-store` (`src/routes/index.tsx`), because its HTML holds this user's numbers."
- "Before you copy this into a real app": delete the last bullet ("Widget data on the first response. …").
- "The other examples", last sentence: "`../next` fetches the tiles' data on the server too; `../vite` and `../react-router` load it in the browser."

## 3. What a person sees

| Situation                   | What they see                                                                                                                                                                                                                                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First load                  | Revenue, the chart's data table and Top products are in the HTML with `aria-busy="false"`. The form tile says Loading until scripts run, and the chart draws at hydration. There are no `/api/` requests and no layout shift.                                                                             |
| A query fails on the server | That tile says Loading in the HTML, with no error text or error object sent. The browser fetches with the usual retries, then shows data or "Couldn't load this widget. … Try again". Other tiles are unaffected, and nothing is logged on the server by default.                                         |
| Viewer or manager           | The same prefetched data: the user comes from `currentUser()` on the server and both demo users have the same store. The viewer has no Edit button and the form tile says "Your account can't use this form." A store the user may not read is refused by the handler on the server exactly as over HTTP. |
| After a save or edit        | The `QueryClient` lives for the page. Existing tiles keep their data; a widget added in the wizard fetches in the browser. After Save and a reload, the server prefetches for the saved dashboard.                                                                                                        |
| Filters                     | The server uses each variable's declared default, and the page passes no `initialVariables` on either side. Changing a filter fetches in the browser. Changing back within 60 seconds shows the cached answer with no request.                                                                            |
| Logging a sale              | Invalidates and refetches three tiles at once; `staleTime` doesn't delay it. After a reload the server's HTML includes the sale (needs 2.0).                                                                                                                                                              |
| Refresh button on a tile    | Fetches, as before.                                                                                                                                                                                                                                                                                       |

## 4. Test tooling

**`scripts/examples/test.mjs`**

- Add `const PREFETCHING = new Set(['next', 'tanstack-start']);` with this comment: "The examples that fetch widget data on the server. Named here and not read from the page: a broken prefetch must fail, not pass as an example that doesn't prefetch (decision 152)."
- `main()` throws if a name in the set isn't in `listExamples()`.
- `testExample` passes `prefetches: PREFETCHING.has(name)` to `smoke()`.
- `checkInstalled` is widened, for every example. Any lockfile `packages` key that ends in `node_modules/@tanstack/react-query` or `node_modules/@tanstack/query-core` and isn't exactly that top-level key throws: "A second copy of @tanstack/react-query was installed at <key>. Pin the example's version inside the range @tileloom/react depends on."
- For a prefetching example, `checkInstalled` also throws if the copy's `package.json` has no `@tanstack/react-query` dependency. Otherwise the example would be importing a hoisted transitive package; the prototype built without the dependency.

**`scripts/examples/smoke.mjs`**

- `smoke({ …, prefetches })`. `watch()` also returns `requests`, every request the page sent.
- **The data is in the server's HTML.** When `prefetches`, in every pass, before `page.goto`:
  - Set the step to "the server's HTML has the data".
  - Open a second page in `browser.newContext({ javaScriptEnabled: false })` and go to the URL.
  - Assert the Revenue tile's text matches `MONEY`.
  - Assert Top products has at least one `listitem`.
  - Assert Items sold per day doesn't contain "Loading".
  - Assert all three articles have `aria-busy="false"`.
  - Assert that page sent no request whose path starts with `/api/`.
  - Close the context.
  - With scripts off nothing can fetch, so what is shown came from the server. This check fails on today's examples, as I observed.
- **The first load makes no data request.** A helper `noDataRequest(requests, open, from, when)` waits for `quiet(open)`, then asserts that no request from index `from` has a path starting with `/api/`. Its message: "the page asked for data <when>, though the server sent it with the page: <list>". It is called when `prefetches`:
  - in `manager`, after the first `dataShown`, in place of the existing "the page never asked the server for revenue" assertion; that assertion stays for the other examples;
  - in `manager`, after the reload that follows the save (`from` marked just before `page.reload()`);
  - in `viewer`, after `dataShown`;
  - in `damaged`, after `dashboardShown`.
- By the time `dashboardShown` returns the form tile has left Loading, so the grid is live and a missing `staleTime` would already have fired its refetch.
- **For every example:** in `manager`, keep the revenue text after the sale. After the save's reload, assert the Revenue tile shows the same text ("a logged sale was gone after a reload"). This catches the two-module-copies bug.
- Unchanged for vite and react-router: every existing assertion and the three passes. They get only the widened single-copy check, which they pass today, and the sale-survives-reload line.
- Not asserted: a `/_serverFn/` request, and all fetch/XHR. A framework may make its own fetches, and `/api/` is the contract every example shares.

## 5. Docs

**`examples/README.md`**

- The `next` bullet: "…A server component loads the dashboard and the tiles' data, route handlers serve the data after that, and a server action saves."
- The `tanstack-start` bullet, likewise: "A route loader gets the dashboard and the tiles' data from a server function…".
- A new contract point 8: "An example that fetches widget data on the server has `@tanstack/react-query` as a direct dependency, at an exact version inside the range `@tileloom/react` depends on, and is named in `PREFETCHING` in `scripts/examples/test.mjs`. The smoke test then requires the data in the server's HTML and no request to `/api/` on the first load. No example may install a second copy of `@tanstack/react-query` or `@tanstack/query-core`."
- The `pnpm test:examples` paragraph: mention the single-copy check.

**Root `README.md`**

- Yes, the section may now point at the examples. After the "Four things to know" list in "Fetching data on the server", add: "[`examples/next`](examples/next) and [`examples/tanstack-start`](examples/tanstack-start) do this end to end, with a signed-in user. TanStack Start's server functions can't return `dehydrate()`'s output, so that example sends key and data pairs and calls `setQueryData`."
- Leave the two snippet regions untouched, so `pnpm check:readme` still compares them.

**`docs/decisions.md`**

- The last decision is 182. Add a new section at the end, "## Fetching widget data on the server, in the examples", dated 2026-12-12, with decisions 183 to 187:
  - **183:** both examples prefetch. `server/data-sources.ts` calls `shared/handlers.ts` as the session's user. Rejected: HTTP to itself; importing the client file (it uses `@tileloom/react`); a transport factory shared with the client, which would break the byte-identical `client/` files and touch vite and react-router. The duplicated mapping is accepted.
  - **184:** `shared/sales.ts` keeps its map on `globalThis`, with the Next.js measurement above.
  - **185:** Next.js uses `dehydrate`/`hydrate`. Start uses pairs and `setQueryData`, with `[...queryKey] as JsonValue[]`, and sets `Cache-Control: private, no-store` on the page.
  - **186:** the smoke assertions: the scripts-off page, no `/api/` request, and the sale surviving a reload. The named set lives in `test.mjs`.
  - **187:** the single-copy check covers `react-query` and `query-core` for every example. The `@tileloom/*` range goes to `>=0.10.0 <1` in these two examples only.

**`ROADMAP.md`**

- Tick the item and reword it to the past: "…shown in `examples/next` and `examples/tanstack-start`; the smoke test requires the data in the server's HTML and no data request on the first load (decisions 89, 152, 183 to 187)". Drop the "This waits until…" sentences.

**Other**

- No changeset: no published package changes.
- `docs/site-plan.md` and the site's pages are left to the documentation agent. Its Next.js and TanStack Start pages likely repeat the "tile frames showing Loading" sentence.

## 6. Deliberately left out

- Prefetching in vite (it has no server render) and react-router (not in the roadmap item).
- `initialVariables` or filters read from the URL on the server.
- Streaming or not awaiting slow queries, and server-side logging of failed queries. The README gives one sentence on each.
- A smoke pass for a query that fails on the server. The library's tests cover decision 151, and the smoke test counts any 4xx as a problem. I checked the behaviour by hand.
- The `server-only` package, a shared `QueryClientProvider`, and a static check in `check.mjs` for the react-query pin. The install check already fails on a pin outside the range.
- Sharing the result mapping between the client and server data sources.
- Any theme or styling change, and any new prop or export in `@tileloom/*`.

Scratch files, including the two Playwright scripts, are in `/tmp/claude-0/-home-user-tileloom/52252b61-e9cf-5c39-a203-2c6c184f8694/scratchpad`. The prototype copies are under `tmp/tileloom-examples-MC8Nxp` there, with `node_modules` removed.
