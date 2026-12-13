# @tileloom/app

Build a data app (a CRM, an admin, a back office) from a short typed spec instead of pages of
generated React. You write the records and what can be done to them once, as code. The pages,
filters and navigation are a plain object that TypeScript checks against that code, that
serializes to JSON, and that a person can review in one sitting.

Not on npm yet. [`apps/crm`](../../apps/crm) is a whole CRM built with it.

## The parts

```ts
import { defineAction, defineApp, defineCatalog, defineEntity } from '@tileloom/app';
import * as z from 'zod';

// 1. An entity: its fields as zod, and a source that answers a query plan.
const deal = defineEntity({
  name: 'Deal',
  plural: 'Deals',
  fields: z.object({
    id: z.string(),
    name: z.string().min(1),
    ownerId: z.string().meta({ ref: 'user' }), // points at another entity
    stage: z.enum(['Open', 'Won']),
    amount: z.number().meta({ format: 'currency' }),
  }),
  title: 'name',
  search: ['name'],
  source: { list, get, create, update }, // see "Sources" below
});

// 2. Actions: what a person can do to a record, and what else it changes.
const markWon = defineAction(deal, {
  label: 'Mark as won',
  description: 'Closes the deal as won.',
  changes: [activity],
  optimistic: () => ({ stage: 'Won' }),
  run: (record) => api.markWon(record.id),
});

const catalog = defineCatalog({ entities: { user, deal, activity }, actions: { markWon } });

// 3. The app: plain data that names what's in the catalog.
export const app = defineApp(catalog, {
  title: 'Sales',
  state: {
    owner: { type: 'record', entity: 'user', label: 'Owner', scope: 'app', url: true },
  },
  resources: {
    deals: {
      entity: 'deal',
      list: {
        columns: ['name', 'ownerId', 'stage', 'amount'],
        where: { ownerId: { $state: 'owner' } },
        search: true,
      },
      detail: { fields: ['name', 'ownerId', 'stage', 'amount'], actions: ['markWon'] },
      form: { fields: ['name', 'ownerId', 'stage', 'amount'] },
    },
  },
  pages: {
    home: { path: '/', title: 'Pipeline', view: { dashboard: 'pipeline', editable: true } },
  },
  nav: ['home', 'deals'],
});
```

A misspelt field, entity, state, action or nav name is a type error. `defineApp` runs the same
checks when it runs, for a spec that arrives as JSON, and throws an `AppSpecError` that lists
every problem.

A resource gives an entity four pages: a list (`/deals`), a record (`/deals/:id`), and, with a
`form`, new and edit pages. The list pages through rows, sorts by column, searches, and shows the
filters its `where` reads from shared state. The record page lists related records (`related`)
and the actions named in `actions`. A page in `pages` can show any of these views, a dashboard,
or a block.

## Shared state

Each value in `state` has a scope. `app` keeps its value while the person moves between pages;
`page` starts again at its default on each visit. `url: true` keeps it in the URL, so a link
opens the same view; keep anything private out of it. A `record` state's default can come from
the host: `default: { $ctx: 'userId' }`.

A view reads state with `{ $state: 'owner' }`, the host's context with `{ $ctx: 'tenantId' }`,
and the route's parameters with `{ $param: 'id' }`. A filter whose value is empty is left out,
so an Owner filter set to Any shows every owner. Dashboard pages get the shared state as their
context too, so a tile can follow the same filter with `bind('owner', '')`.

## Sources

`list(plan, context)` gets a plan (`where`, `search`, `sort`, `offset`, `limit`) and returns
`{ rows, total }`. Answer it where the data is, and return one page. A source that can't do every
part lists the parts it can in `answers`, and tileloom does the rest with the rows it gets back.
`runPlan(rows, plan, searchFields)` answers a plan over rows in memory.

`allows(operation, context)` hides the create and edit buttons from people who can't use them.
The source has to refuse the write as well: the browser can call it anyway.

Every read and write goes through TanStack Query under the entity's key. An edit or an action
shows at once in every cached list and record, rolls back if the source fails, and then every
query on the entities it changed fetches again.

## Mounting it

```tsx
import { AppProvider, AppView } from '@tileloom/app/react';
import { useTanStackRouter } from '@tileloom/app/tanstack-router';
import '@tileloom/react/styles.css';

function Root() {
  return (
    <AppProvider
      app={app}
      router={useTanStackRouter()}
      context={{ userId, role }}
      dashboards={dashboards}
    >
      <AppView />
    </AppProvider>
  );
}
```

Mount it where every path under the app reaches it: in TanStack Router, render it from the root
route and add a `$` route. `AppView` is the navigation and the page; use `AppNav` and `AppPage`
to lay them out yourself. `blocks` maps the catalog's block names to React components, and
`dashboards` says where dashboard pages load from and save to.

The router is a small object: the current path and search, and a way to navigate.
`useBrowserRouter(base)` uses the browser's history, for an app without a router. For other
routers, a few lines do it. These two are sketches; only the TanStack Router and browser
adapters are tested in this repository.

```tsx
// Next.js App Router, in a client component.
const pathname = usePathname();
const searchParams = useSearchParams();
const next = useRouter();
const router: AppRouter = {
  path: pathname,
  search: Object.fromEntries(searchParams),
  navigate: (to, options) => {
    const query = new URLSearchParams(to.search ?? {}).toString();
    const href = query ? `${to.path}?${query}` : to.path;
    if (options?.replace) next.replace(href, { scroll: false });
    else next.push(href);
  },
};

// React Router.
const location = useLocation();
const navigate = useNavigate();
const router: AppRouter = {
  path: location.pathname,
  search: Object.fromEntries(new URLSearchParams(location.search)),
  navigate: (to, options) =>
    navigate(
      { pathname: to.path, search: new URLSearchParams(to.search ?? {}).toString() },
      { replace: options?.replace },
    ),
};
```

## Blocks

When the spec can't say it (a Kanban board, a custom chart), write a React component, list its
props as zod in the catalog's `blocks`, pass the component to `AppProvider`'s `blocks`, and place
it on a page with `{ block: 'kanban', props: { … } }`. The props are checked against the schema,
in types and in `defineApp`.

## For models

`@tileloom/app/catalog` turns a catalog into what a model needs to write a spec for it.
`describeCatalog(catalog)` is every entity with its fields, every action and every block's props
as JSON Schema, as plain JSON. `appPrompt(catalog)` is a system prompt: the spec's format, the
rules `defineApp` checks, and those names. Pass what the model returns to `defineApp`; an
`AppSpecError` lists every problem, which you can send back to the model to fix.

## Saving dashboards

`@tileloom/app/storage` holds the storage contract of decisions 112 and 113 and two adapters.
A `DashboardStorage` needs `load` and `save`; `list`, `create`, `rename` and `remove` are
optional. `load` may return a revision, which `save` gets back so it can refuse a stale write by
throwing `DashboardConflictError`.

- `localStorageAdapter(prefix?)` keeps dashboards in the browser. Its revision is a counter, so
  two tabs editing one dashboard conflict instead of overwriting each other.
- `httpAdapter(base, init?)` talks to a REST endpoint: `GET`, `PUT` with `If-Match`, `POST`,
  `PATCH` with `{ title }` and `DELETE`, under `base`. The revision is the `ETag`; a 409 or 412
  is a conflict. `init` adds headers or credentials to every request.

Saved JSON is parsed as data and goes through `loadDashboard` before it is shown; it is never run.

Pass an adapter as `dashboards.storage` on `AppProvider`, instead of `load` and `save`. A
dashboard page then loads and saves under its name, starts empty when nothing is saved, warns
before the tab closes while it has unsaved edits, and on a conflict keeps the edits and says the
dashboard changed elsewhere.

`useDashboards()` lists the saved dashboards and returns `create`, `rename` and `remove`,
refreshing the list after each. tileloom ships no list UI; build one from these.

A dashboard view with `filtersInUrl: true` keeps its filter values in the URL, through the same
router adapter as the shared state, so a link reopens the dashboard filtered. Values read from
the URL are checked like `initialVariables`. A variable named like a shared state value stays
out of the URL.

To render a dashboard page on the server without a loading state, load it there and pass it as
`dashboards.initial`, by page name: `{ pipeline: { dashboard, revision } }`.
