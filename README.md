# tileloom

[![CI](https://github.com/tebinraouf/tileloom/actions/workflows/ci.yml/badge.svg)](https://github.com/tebinraouf/tileloom/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/tebinraouf/tileloom/badge)](https://scorecard.dev/viewer/?uri=github.com/tebinraouf/tileloom)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17936/badge)](https://www.bestpractices.dev/projects/17936)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

An embeddable dashboard builder for React apps. Your users click "Add widget", pick a widget
type and a data source, configure it, and drag it into place on a grid.

Your app stays in charge of data and storage. You register the data sources and decide where
dashboards are saved; tileloom never makes a network request or writes to storage itself.

> **Status:** 0.x and moving fast. A minor version can change the API;
> [Stability](#stability) says what won't break and what 1.0 waits for. The packages are on npm as
> [`@tileloom/core`](https://www.npmjs.com/package/@tileloom/core),
> [`@tileloom/react`](https://www.npmjs.com/package/@tileloom/react) and
> [`@tileloom/widgets`](https://www.npmjs.com/package/@tileloom/widgets), each published with
> provenance. See the [roadmap](ROADMAP.md) for what's next.

## Goals

These are the design goals for 0.1.0. The [roadmap](ROADMAP.md) tracks which are built.

- Widget parameters can be bound to values from the host page, such as the customer being
  viewed, so one saved dashboard works for every customer.
- A data source is an object with a `query` function, so REST, GraphQL, SQL behind an API and
  in-memory arrays all plug in the same way.
- Dashboards are saved as plain JSON with a schema version and a migration helper. Store them
  wherever you like.
- No theme of its own: the dashboard takes on your page's colors, font and light or dark mode.
  Set `--tl-*` CSS variables to adjust it, or import the shadcn preset to reuse your shadcn
  tokens. The stylesheet only applies inside the dashboard, and your app doesn't need Tailwind.
- Bundle size is checked on every pull request. Edit-mode code, moving and resizing tiles
  included, loads when someone presses Edit, and the line and bar charts download their drawing
  library when the first chart draws.
  [What your app downloads](#what-your-app-downloads) lists the rest.

## Packages

| Package             | What it is                                                          |
| ------------------- | ------------------------------------------------------------------- |
| `@tileloom/core`    | Types, registries, schema validation, migrations, context bindings. |
| `@tileloom/react`   | `<Dashboard>`, the grid, the add-widget wizard and widget chrome.   |
| `@tileloom/widgets` | Optional built-in widgets: KPI card, line, bar, table, list.        |

Most apps install `@tileloom/react` (it re-exports `core`) and, optionally, `@tileloom/widgets`.
The only peer dependencies are `react` and `react-dom` (18.2 or 19).

## Works with

tileloom is a set of React components, so it goes wherever React runs. Each setup below has a
complete example app in this repository: the same dashboard, with a server, a signed-in user and
a saved layout. A setup is listed only while CI builds its example against the packages from the
same commit and drives it in a browser.

<!-- works-with:start -->

| Example app                                          | Tested with                                      | Needs Node.js  |
| ---------------------------------------------------- | ------------------------------------------------ | -------------- |
| [Vite single-page app](examples/vite)                | Vite 8.4.2, React 19.3.1                         | 22.18 or newer |
| [Next.js App Router](examples/next)                  | Next.js 16.5.1, React 19.3.1                     | 22 or newer    |
| [TanStack Start](examples/tanstack-start)            | TanStack Start 1.170.1, Vite 8.4.2, React 19.3.1 | 22.12 or newer |
| [React Router framework mode](examples/react-router) | React Router 7.18.7, Vite 8.4.2, React 19.3.1    | 22.12 or newer |

<!-- works-with:end -->

The versions are the ones pinned in each example's `package.json`, and CI fails if this table
falls behind them. The examples run on the React shown. React 18, from 18.2, is a supported peer
dependency too, covered by the packages' server-rendering tests and not by an example.

Copy an example and run it:

```sh
npx degit tebinraouf/tileloom/examples/vite my-dashboard
cd my-dashboard
npm install
npm run dev
```

For another one, change `vite` to `next`, `tanstack-start` or `react-router`. The
[Frameworks page](https://tebinraouf.github.io/tileloom/docs/frameworks) runs the example
dashboard live and says how the examples differ.

Using something else? tileloom depends on React and on no framework, but nothing outside this
table is tested. If you get it running elsewhere, or can't,
[tell us in Discussions](https://github.com/tebinraouf/tileloom/discussions).

## Built with

tileloom is a thin layer over some excellent open-source libraries. They're installed
automatically as dependencies, and each is worth a look on its own.

| Library                                                                     | Used for                                          | In        |
| --------------------------------------------------------------------------- | ------------------------------------------------- | --------- |
| [TanStack Query](https://tanstack.com/query)                                | Fetching, caching and refreshing widget data      | `react`   |
| [TanStack Form](https://tanstack.com/form)                                  | The wizard's generated configuration forms        | `react`   |
| [TanStack Store](https://tanstack.com/store)                                | Editor state: the draft dashboard and undo        | `react`   |
| [TanStack Table](https://tanstack.com/table)                                | The table widget                                  | `widgets` |
| [TanStack Virtual](https://tanstack.com/virtual)                            | Rendering long tables and lists                   | `widgets` |
| [react-grid-layout](https://github.com/react-grid-layout/react-grid-layout) | Moving and resizing tiles in edit mode            | `react`   |
| [Zod](https://zod.dev)                                                      | Schemas for dashboards, params and widget options | `core`    |
| [shadcn/ui](https://ui.shadcn.com)                                          | UI components for the wizard and widget chrome    | `react`   |
| [Tailwind CSS](https://tailwindcss.com)                                     | Styling, compiled to one CSS file at build time   | `react`   |
| [Apache ECharts](https://echarts.apache.org)                                | Line and bar charts                               | `widgets` |
| [Lucide](https://lucide.dev)                                                | Icons                                             | `react`   |

Development tooling: [pnpm](https://pnpm.io), [TypeScript](https://www.typescriptlang.org),
[tsup](https://tsup.egoist.dev), [Vitest](https://vitest.dev),
[Testing Library](https://testing-library.com), [Vite](https://vite.dev),
[TanStack Router](https://tanstack.com/router) (playground),
[Storybook](https://storybook.js.org), [Changesets](https://github.com/changesets/changesets),
[size-limit](https://github.com/ai/size-limit), [publint](https://publint.dev) and
[Are the Types Wrong?](https://arethetypeswrong.github.io).

## Quickstart

```sh
npm install @tileloom/react @tileloom/widgets zod
```

This example is copied from a file that's type-checked in CI, so it stays in step with the
API.

<!-- quickstart:start -->

```tsx
import { useState } from 'react';
import {
  bind,
  Dashboard,
  defineDataSource,
  loadDashboard,
  type DashboardJson,
} from '@tileloom/react';
import { kpi } from '@tileloom/widgets/kpi';
import { line } from '@tileloom/widgets/line';
import '@tileloom/react/styles.css';
import * as z from 'zod';

// 1. Data sources: your code, calling your API. tileloom never fetches anything itself.
//    A thrown error shows in the widget, with a Try again button.
async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Couldn't load ${url} (HTTP ${response.status})`);
  return response.json() as Promise<T>;
}

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: z.object({ customerId: z.string() }),
  async query({ customerId }, { signal }) {
    const { total, lastMonth } = await getJson<{ total: number; lastMonth: number }>(
      `/api/customers/${customerId}/revenue`,
      signal,
    );
    return { value: total, previous: lastMonth, unit: 'USD' };
  },
});

const orders = defineDataSource({
  id: 'orders',
  name: 'Orders per day',
  returns: 'series',
  paramsSchema: z.object({ customerId: z.string() }),
  async query({ customerId }, { signal }) {
    const days = await getJson<{ date: string; count: number }[]>(
      `/api/customers/${customerId}/orders`,
      signal,
    );
    return {
      x: { type: 'date' },
      series: [{ key: 'orders', label: 'Orders', points: days.map((d) => [d.date, d.count]) }],
    };
  },
});

// 2. A starting dashboard. `bind('customerId')` reads the value from the page's context,
//    so one saved dashboard works for every customer.
const starter: DashboardJson = {
  version: 2,
  title: 'Customer overview',
  layout: {
    lg: [
      { i: 'revenue', x: 0, y: 0, w: 4, h: 3 },
      { i: 'orders', x: 4, y: 0, w: 8, h: 5 },
    ],
  },
  widgets: [
    {
      id: 'revenue',
      type: 'kpi',
      title: 'Revenue',
      queries: [
        { slot: 'value', dataSourceId: 'revenue', params: { customerId: bind('customerId') } },
      ],
    },
    {
      id: 'orders',
      type: 'line',
      title: 'Orders',
      queries: [
        { slot: 'primary', dataSourceId: 'orders', params: { customerId: bind('customerId') } },
      ],
    },
  ],
};

// 3. Render it. You decide where dashboards are saved; here it's localStorage.
export function CustomerDashboard({ customerId }: { customerId: string }) {
  const [saved, setSaved] = useState<DashboardJson>(() => {
    const result = loadDashboard(JSON.parse(localStorage.getItem('dashboard') ?? 'null'));
    return result.ok ? result.dashboard : starter;
  });

  return (
    <Dashboard
      dashboard={saved}
      widgetTypes={[kpi, line]}
      dataSources={[revenue, orders]}
      context={{ customerId }}
      contextSchema={z.object({ customerId: z.string() })}
      canEdit
      onSave={(next) => {
        localStorage.setItem('dashboard', JSON.stringify(next));
        setSaved(next);
      }}
    />
  );
}
```

<!-- quickstart:end -->

Press Edit on the dashboard to move, resize, change and remove widgets, or add one through the
wizard. Dashboard settings in the same toolbar sets the dashboard's title and how often its
widgets refresh. Save passes the result, `title` and `refreshInterval` included, to `onSave`. Try
it on the [playground](https://tebinraouf.github.io/tileloom/playground).

A dashboard can also declare `variables` (text, number, select or date range), and a param reads
one with `bindVariable('region')`, saved as `{ "$var": "region" }`. Variables are kept apart
from `context`, so nothing in a dashboard can stand in for a value your page provides.
Dashboards are saved as version 2, and `loadDashboard` and `<Dashboard>` upgrade version 1 on
load.

Authors don't need code for either half. In edit mode, Edit filters in the toolbar opens a
dialog that adds, changes and removes the dashboard's variables, which it calls filters, as the
bar does: a label, a type, a name, a default, and the choices of a dropdown, typed one per line
as `north` or `north = North`. Saving the dialog is one edit. It reaches you through `onChange`
and `onSave` like any other, with `dashboard.variables` as the new list, or without the key
when no filter is left. A filter that widgets read keeps its name and type in the dialog, so a
rename there can't break their bindings. The dialog doesn't reorder filters: their order is
the order of `variables` in the JSON. Its code is downloaded when Edit filters is first pressed.

Binding is on the wizard's data step, where the "Where … comes from" picker lists every
variable a param can read, next to the context keys: "The Region filter", or "The Period
filter's start date" for one end of a date range. A text param takes text and select variables
and either end of a date range, a number param takes number variables, and a select param takes
select variables whose options it all accepts.

The dialog's strings are in `labels.filterEditor`, and you override the ones you need:
`labels={{ editFilters: 'Modifier les filtres', filterEditor: { add: 'Ajouter un filtre' } }}`.
Their English defaults load with the dialog, so `defaultLabels` has no `filterEditor` key; the
`FilterEditorLabels` type lists them.

A dashboard that declares variables gets a filter bar above its grid, with one control per
variable. When a viewer changes a filter, the tiles bound to that variable refetch and keep
showing their previous data until the new data arrives. tileloom never reads or writes the URL.
To keep filters across a reload or share them in a link, pass `initialVariables` and listen to
`onVariablesChange`:

```tsx
import { useState } from 'react';
import { Dashboard, type VariableValue } from '@tileloom/react';

function readFilters(): Record<string, VariableValue> {
  try {
    return JSON.parse(new URLSearchParams(location.search).get('filters') ?? '{}');
  } catch {
    return {};
  }
}

export function Report() {
  const [initialVariables] = useState(readFilters);
  return (
    <Dashboard
      dashboard={dashboard}
      widgetTypes={widgetTypes}
      dataSources={dataSources}
      initialVariables={initialVariables}
      onVariablesChange={(variables) => {
        const query = new URLSearchParams({ filters: JSON.stringify(variables) });
        history.replaceState(null, '', `?${query}`);
      }}
    />
  );
}
```

- `initialVariables` is read once, when the dashboard mounts. To load other values later, remount
  the dashboard with a new `key`.
- tileloom checks whatever `readFilters` returns against the declared variables, so the host
  doesn't have to. A name the dashboard doesn't declare, or a value that doesn't fit its
  variable, is ignored and that variable starts at its declared default.
- `onVariablesChange` is called when a viewer changes a filter, not on mount. It gets every
  variable that has a value, and passing that object back as `initialVariables` gives the same
  filters again.
- Filter values are never written into the dashboard JSON. Save passes on the declarations as
  they were.

### Your page's CSS and the dashboard

The dashboard takes your page's text color, font, alignment and light or dark mode from the
element you put it in, and your `--tl-*` variables. Your rules for element types, like
`h2 {}`, `button {}` or `button:hover {}`, apply to your elements only: tileloom's own headings,
buttons, inputs and tables keep their sizes, spacing and look. Your widgets and input
components keep your styles, and text links keep your link color. To change tileloom's own
elements on purpose, use `!important` or a selector that starts with `:root .tl-root`, for
example `:root .tl-root h2 { font-size: 1.25rem }`.

In a right-to-left page (`dir="rtl"` on `<html>` or a wrapper) text starts at the right. The
built-in widgets keep each number in its own direction, so the KPI card shows `-1,200` and
`+7.4%`, not `1,200-` and `7.4%+`. Charts keep time running left to right and put the legend at
the top right. Pass translated `labels` and a `locale` such as `ar-EG` or `he-IL` to the widget
builders to match your app.

### Server components

The `@tileloom/react` and `@tileloom/widgets` builds start with `'use client'`. A React Server
Component can import `<Dashboard>` and the widget types and render them, without a wrapper file
of your own. `@tileloom/core` has no such line, so loading, validating and migrating a dashboard,
and running actions, work on the server.

```tsx
// A server component. No 'use client' here, and no wrapper file for <Dashboard>.
import { loadDashboard } from '@tileloom/core';
import { Dashboard } from '@tileloom/react';
import { kpi } from '@tileloom/widgets/kpi';
import { line } from '@tileloom/widgets/line';
import '@tileloom/react/styles.css';
import { dataSources } from './data-sources'; // your file; it starts with 'use client'

export default async function CustomerPage({ customerId }: { customerId: string }) {
  const result = loadDashboard(await readSavedDashboard(customerId)); // runs on the server
  if (!result.ok) return <p>This dashboard couldn't be loaded.</p>;
  return (
    <Dashboard
      dashboard={result.dashboard}
      widgetTypes={[kpi, line]}
      dataSources={dataSources}
      context={{ customerId }}
    />
  );
}
```

Two things to know. In a server file, import core's functions from `@tileloom/core`: the same
names imported from `@tileloom/react` are references to client code and can't be called there.
And props that go from a server component to `<Dashboard>` have to be serializable. The dashboard
JSON and `context` are. Data sources, a `contextSchema` and callbacks like `onSave` aren't, so
define them in a file that starts with `'use client'` and import them from it.

This works with both of Next.js's bundlers, Turbopack and webpack (`next build --webpack`).

### Server rendering

`<Dashboard>` renders on the server, on React 18 and 19, with `renderToString`,
`renderToPipeableStream` or whatever your framework uses:

```tsx
// On the server
const html = renderToString(
  <Dashboard dashboard={saved} widgetTypes={widgetTypes} dataSources={dataSources} />,
);

// In the browser: the same element
hydrateRoot(
  container,
  <Dashboard dashboard={saved} widgetTypes={widgetTypes} dataSources={dataSources} />,
);
```

The HTML has the title, the filter bar and every tile in its place. A tile shows "Loading" unless
its data was fetched on the server (next section). Data sources and actions are never called
while rendering. There is nothing to configure and no width to pass: until the dashboard has
measured itself, CSS places the tiles, at the same spots the grid then uses, so nothing jumps
when the scripts arrive. The dashboard needs a parent that gives it a width; it doesn't size its
parent.

### Fetching data on the server

By default the tiles load their data in the browser. To send the data with the page, run the
dashboard's queries on the server and hand the results to `<Dashboard>` through `queryClient`.

`dashboardQueries` lists the requests a dashboard makes, each with the key `<Dashboard>` will
look under. The snippets use TanStack Query directly, so add `@tanstack/react-query` to your app,
at a version in the range `@tileloom/react` depends on, so that one copy is installed.

<!-- prefetch-server:start -->

```ts
// On the server, once per request.
import { dehydrate, QueryClient, type DehydratedState } from '@tanstack/react-query';
import type { AnyDataSource, Dashboard } from '@tileloom/core';
import { dashboardQueries } from '@tileloom/core/queries';

export async function prefetchDashboard(
  dashboard: Dashboard,
  // Your server's data sources: the ids the browser's have, reading your database directly.
  dataSources: readonly AnyDataSource[],
  context: Record<string, unknown>,
): Promise<DehydratedState> {
  // One client per request: its data is this user's.
  const queryClient = new QueryClient();
  const queries = dashboardQueries(dashboard, { dataSources, context });
  // A query that fails is left out; its tile loads in the browser instead.
  await Promise.all(queries.map((query) => queryClient.prefetchQuery(query)));
  // Plain JSON. Send it to the browser the way your framework sends props or loader data.
  return dehydrate(queryClient);
}
```

<!-- prefetch-server:end -->

In the browser, put what the server sent into the client you pass to `<Dashboard>`. In Next.js
this is a client component, and the server component gives it `prefetched` as a prop:

<!-- prefetch-client:start -->

```tsx
'use client';
import { useState } from 'react';
import { hydrate, QueryClient, type DehydratedState } from '@tanstack/react-query';
import { Dashboard, type DashboardProps } from '@tileloom/react';

export function PrefetchedDashboard({
  prefetched,
  ...props
}: DashboardProps & { prefetched: DehydratedState }) {
  const [queryClient] = useState(() => {
    // Data that came with the page counts as fresh for a minute. Without a staleTime every tile
    // would fetch again as soon as the page hydrates.
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
    hydrate(client, prefetched);
    return client;
  });
  return <Dashboard {...props} queryClient={queryClient} />;
}
```

<!-- prefetch-client:end -->

Four things to know.

- Give `dashboardQueries` the same `dashboard`, `context` and `initialVariables` you give
  `<Dashboard>`. If they differ, the keys differ, and the tile loads in the browser as if nothing
  had been fetched.
- The data sources you pass on the server are your own server code: the same ids and the same
  results as the browser's, read straight from your database, with the same permission checks.
  Import `defineDataSource` from `@tileloom/core` there.
- Make a new `QueryClient` for every request. One shared between requests would show one user's
  data to the next.
- Set a `staleTime` on the browser's client. Without one, every tile fetches again as soon as the
  page hydrates.

[`examples/next`](examples/next) and [`examples/tanstack-start`](examples/tanstack-start) do this
end to end, with a signed-in user. TanStack Start's server functions can't return `dehydrate()`'s
output, so that example sends key and data pairs and calls `setQueryData`.

A query that fails on the server is skipped, and its tile loads in the browser, where it is
fetched again; if it fails there too, the usual error shows with Try again. The page waits for
the slowest query; to leave one out, filter the list by `dataSourceId`. Queries that wait for a
context value or a filter aren't in the list.

The page now has the user's data in its HTML. If that data differs from one user to the next,
don't let a shared cache or a CDN store the page.

Your widgets now render on the server too. A component that reads `window` or `document` should
do it in an effect. Charts draw once the page hydrates. If you fetch on the server, pass the same
`locale` to `createKpiWidget` and the other widget builders on both sides, or numbers change
format when the page hydrates. A widget's own buttons, such as a table's column headers, are in
the HTML and can be reached with Tab before the scripts arrive; whichever has focus keeps it
when the dashboard takes over.

### What your app downloads

A Vite app with one KPI tile and nothing else builds to a first JavaScript file of about 438 kB
(135 kB gzipped), under the 500 kB above which Vite warns "Some chunks are larger than 500 kB
after minification". This is what is in that file:

| What                                                      | Minified     | Shared with the rest of your app                      |
| --------------------------------------------------------- | ------------ | ----------------------------------------------------- |
| React and React DOM                                       | about 218 kB | Yes                                                   |
| Zod, which the built-in widgets use for their options     | 92 kB        | Yes, if your code imports `zod` (the quickstart does) |
| react-grid-layout's measuring and packing helpers         | about 23 kB  | No                                                    |
| TanStack Query                                            | 36 kB        | Yes, if your app uses it                              |
| `@tileloom/react` and `@tileloom/core`                    | about 46 kB  | No                                                    |
| The KPI widget, Lucide icons, TanStack Store and the rest | about 23 kB  | Partly                                                |

Other code arrives in files of its own, only when it's needed:

- ECharts, the drawing library of the line and bar charts: about 518 kB (176 kB gzipped),
  downloaded when the first chart draws. The rest of the dashboard doesn't wait for it, and the
  chart's area stays empty until it arrives. Vite names this file in its warning too.
- The add-widget wizard and TanStack Form, when someone presses Edit.
- Moving and resizing tiles: the rest of react-grid-layout, with react-draggable and
  react-resizable, about 69 kB (19 kB gzipped), the first time someone presses Edit. Until it
  arrives the tiles stay where they are, without their move, edit and remove buttons.
- The filter editor, when someone opens Edit filters.
- The form tile, when a dashboard has one.

With a KPI tile and a line chart, the first file is about 447 kB (138 kB gzipped). Earlier
versions put the charts' code in it too, for 1,063 kB in one file. ECharts is a file of over
500 kB by itself, so Vite still warns, naming that file.

The warning is advice, not an error. To keep all of this away from pages that show no
dashboard, load the component that renders `<Dashboard>` with React's `lazy`. The
[Vite guide](https://tebinraouf.github.io/tileloom/docs/vite#chunk-size) shows how.

## Actions

For widgets that change data, a host registers actions next to its data sources and adds the
form tile to its widget types. An action is a function plus a schema. tileloom generates the
form from the schema, checks what the viewer typed, calls `run`, and refetches the tiles that
read the data sources the action changed. It never writes anything itself.

```tsx
import { ActionError, Dashboard, defineAction, formWidget } from '@tileloom/react';
import { kpi, table } from '@tileloom/widgets';
import * as z from 'zod';

const createOrder = defineAction({
  id: 'create-order',
  name: 'Create order',
  description: 'Adds an order to the current store.',
  inputSchema: z.object({
    storeId: z.string(),
    product: z.string().min(1).meta({ title: 'Product' }),
    quantity: z.number().int().min(1).default(1).meta({ title: 'Quantity' }),
  }),
  invalidates: ['orders', 'revenue'],
  confirm: 'Place this order?',
  async run(input, { signal }) {
    const response = await fetch(`/api/stores/${input.storeId}/orders`, {
      method: 'POST',
      body: JSON.stringify(input),
      signal,
    });
    if (response.status === 422) {
      const body = await response.json();
      throw new ActionError('The order was not placed.', body.errors); // { product: 'Out of stock' }
    }
    if (!response.ok) throw new Error(`Orders API answered ${response.status}`);
    return response.json();
  },
});

// Defined once, outside the component, like dataSources.
const actions = [createOrder];

<Dashboard
  dashboard={dashboard}
  widgetTypes={[kpi, table, formWidget]}
  dataSources={[orders, revenue]}
  actions={actions}
  context={{ storeId }}
  contextSchema={z.object({ storeId: z.string().meta({ title: 'store' }) })}
/>;
```

In edit mode the wizard lists Form next to the other widget types. Its second step picks the
action and, for each input, whether viewers fill it in or it follows the page or a filter. A
binding made in code to a context key the wizard doesn't offer, such as a dot path, shows as
"The page's shop.id" and is kept until the author picks something else. A saved form tile
looks like this:

```json
{
  "id": "form-1",
  "type": "form",
  "title": "Create order",
  "queries": [],
  "options": {
    "action": "create-order",
    "inputs": { "storeId": { "$ctx": "storeId" }, "region": { "$var": "region" } }
  }
}
```

- `inputs` uses the same bindings as query params. A bound input is shown read-only with its
  current value, and the viewer can't change what is sent for it. A plain value written here in
  code is a fixed value and behaves the same way. Keys the action's schema doesn't have are
  ignored. A widget's `options` are typed as plain JSON, so in TypeScript write a binding
  out as `{ $ctx: 'storeId' }` there. What `bind('storeId')` returns has the same shape but
  not that type.
- The form has a text field, a number field, a checkbox or a select for each input, or
  [your own components](#your-own-input-components). An array or a nested object gets no
  control, so the action has to work without it, or take it from a binding.
- Input is checked against `inputSchema` before `run`, and `run` gets the parsed result. An
  action without a schema gets `{}` and its tile is a single button.
- Throw an `ActionError` to refuse an input. Its message shows above the button and its
  per-field messages under the fields. Anything else that is thrown shows a generic message
  with Try again, and the thrown error's text is never shown. An `ActionError` with no message
  at all shows the generic message, without Try again.
- After a success the form resets and every tile that reads a data source in `invalidates`
  fetches again. `confirm` asks first, inline in the tile.
- Actions never run in edit mode. The tile shows a disabled preview there. A run that was
  already going when editing started finishes without a word: after a success the form is
  empty, and after a refusal what was typed is still there.
- Pass both `formWidget` and `actions`. With no actions the wizard doesn't offer Form, and a
  saved form tile whose action isn't registered says so instead of showing a form.
- Registering an action is not access control. You can register only the actions a user may
  run, but `run` must still check permission on the server.

### Your own input components

Generated forms and the filter bar use plain `<input>` and `<select>` elements. To use your
design system's inputs in the form tile, the add-widget wizard, the filter bar and the text and
number boxes of the editing dialogs, pass them as `inputComponents`. tileloom still renders each
label, help text and error message, checks the values and moves focus. Your component draws the
control and nothing else.

```tsx
import { Dashboard, type InputComponents, type InputProps } from '@tileloom/react';

function TextInput({
  value,
  onChange,
  onBlur,
  controlProps,
  disabled,
  readOnly,
}: InputProps<'text'>) {
  return (
    <input
      className="my-input"
      {...controlProps}
      value={value}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
    />
  );
}

// Your date picker goes here. A native date input stands in for it.
function DateInput(props: InputProps<'text'>) {
  return (
    <input
      type="date"
      className="my-input"
      {...props.controlProps}
      value={props.value}
      disabled={props.disabled}
      readOnly={props.readOnly}
      onChange={(event) => props.onChange(event.target.value)}
      onBlur={props.onBlur}
    />
  );
}

// Defined once, outside the component, like dataSources.
const inputComponents: InputComponents = { text: TextInput, date: DateInput };

// A field with the schema z.iso.date() has the format "date", so it gets DateInput.
<Dashboard
  dashboard={dashboard}
  widgetTypes={[kpi, table, formWidget]}
  dataSources={[orders, revenue]}
  actions={actions}
  inputComponents={inputComponents}
/>;
```

A key is a field type or a format. For each field tileloom uses the component for its format
if there is one, then the component for its type, then its own input.

| Key           | Used for                              | `value` and `onChange` take                |
| ------------- | ------------------------------------- | ------------------------------------------ |
| `text`        | string fields                         | a string, `''` when empty                  |
| `number`      | number fields                         | a number, or `null` when empty             |
| `boolean`     | boolean fields                        | `true` or `false`                          |
| `select`      | enums and unions of literals          | one of `field.choices`, or `null` for none |
| anything else | fields whose schema names that format | what the field's type takes                |

A field gets a format from `.meta({ format: 'color' })` on its schema, on any field type. A
string schema without one uses Zod's own format: `z.email()` and `z.string().email()` are
`email`, `z.iso.date()` is `date`, `z.iso.datetime()` is `datetime`, `z.url()` is `url`. Formats
come from your schemas only. Saved dashboard JSON can't choose a component. A key that no
field uses is ignored. The four field type names are taken, so don't name a format `text`,
`number`, `boolean` or `select`.

A text field with no component of yours gets a native input for three formats: `email` is
`type="email"`, `url` is `type="url"` and `date` is `type="date"`, with the browser's date
picker. Email and URL boxes always run left to right. Other formats get a plain text box. If
your dark theme doesn't set `color-scheme: dark`, the date picker stays light.

One component can serve more than one field type. Each component gets `kind`, the field's type,
the same as `field.kind`. For a format it's the type of the field the format sits on, so a
`date` component gets `'text'`. Name the types the component takes (`InputProps<'text' |
'number'>`) and `switch (props.kind)` narrows `value` and `onChange`, with no cast:

```tsx
function BoxInput(props: InputProps<'text' | 'number'>) {
  const common = {
    ...props.controlProps,
    className: 'my-input',
    disabled: props.disabled,
    readOnly: props.readOnly,
    onBlur: props.onBlur,
  };
  switch (props.kind) {
    case 'text':
      return (
        <input {...common} value={props.value} onChange={(e) => props.onChange(e.target.value)} />
      );
    case 'number':
      return (
        <input
          {...common}
          inputMode="decimal"
          value={props.value ?? ''}
          onChange={(e) => props.onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
      );
  }
  return null;
}

const inputComponents: InputComponents = { text: BoxInput, number: BoxInput };
```

What a component has to do:

- Spread `controlProps` on the one element that takes focus. It carries the `id` and the ARIA
  attributes that tie the control to tileloom's label, help text and error. A control without
  them has no accessible name. For a group, such as radio buttons, put them on the group.
- Call `onBlur` when focus leaves the control. Fields are checked on blur and on submit. Once
  a field shows a message, each change checks it again, so the message goes as soon as the
  value is fixed.
- Honor `disabled` (edit mode, where the form is a preview) and `readOnly` (a bound value, and
  while a confirm question is open or the action runs). A change made while read-only is
  dropped.
- Don't render a label, help text or an error message. Style the invalid state from `invalid`.
- `kind` isn't an HTML attribute. If you spread the rest of the props onto an element, leave it
  out.
- Call `preventDefault()` on an Enter or Escape key press the control uses itself, to pick an
  option or close a popup. Otherwise Enter submits the form and Escape closes the wizard.
- Render a popup into `element.closest('dialog') ?? document.body`, or use the Popover API. The
  wizard is a modal dialog, and anything outside it can't be clicked while it is open.
- Make the control fill its container (`width: 100%`), and let a select offer "no choice"
  (`onChange(null)`) when `field.required` is false.
- Give a button inside your control `type="button"`. The wizard and Edit filters are forms, and
  a plain button submits them.
- Define the components and the `inputComponents` object outside your component. New ones on
  every render remount the inputs, and the one being typed in loses focus.

Whatever a component sends is checked like the built-in input's value: the field's own checks,
then the action's `inputSchema` or the widget's schema. A value of the wrong type, such as the
DOM event passed straight to `onChange`, is ignored, and the console says so in development. If
a component throws while rendering, that field shows the built-in input, and so do the fields
when the code that draws your components can't be downloaded.

The same components draw the filter bar: `text`, `number` and `select` for those filter types,
and `date`, twice, for a date range. Without a `date` component a date range keeps the built-in
date inputs. A filter's control fills in after the page loads, and never while someone is typing
in the bar.

In the Edit filters and dashboard settings dialogs, text and number boxes use your `text` and
`number` components. In Edit filters, the Type and Default dropdowns use your `select`
component, with the visible texts as `field.choices` as in the filter bar, and the default dates
use your `date` component, as `YYYY-MM-DD` or `''`. The Choices box and the dashboard settings'
Auto-refresh dropdown stay built-in. A Default dropdown keeps the built-in one while two choices
show the same text, or one shows no text.

A dropdown filter's component gets the options' visible texts as `field.choices` ("Europe", not
`eu`), and tileloom maps the chosen text back to the option's value. A dropdown filter keeps the
built-in dropdown when two of its options show the same text, or when an option has no text (or
only spaces). A date range's component gets dates as `YYYY-MM-DD` strings, `''` for none, and
must send them back the same way. The
[host input stories](https://tebinraouf.github.io/tileloom/storybook/?path=/story/dashboard-form-tile--host-inputs)
show a text input, a number input, a switch, a popup select and a date input in a form tile, in
the wizard, in the filter bar and in Edit filters.

`defineAction`, `ActionError`, `createActionRegistry` and `runAction` also come from
`@tileloom/core/actions`, for running an action outside a dashboard. `runAction` never rejects.
It resolves to an outcome, and `outcome.status` says how the run ended:

- `success`: `run` resolved. The outcome has `data` and a copy of `invalidates`.
- `invalid`: the input failed `inputSchema`, and `run` was not called.
- `rejected`: `run` threw an `ActionError`.
- `error`: anything else was thrown, or `runAction` was called without an action.
- `aborted`: the signal aborted.

[Forms and actions](https://tebinraouf.github.io/tileloom/docs/actions) on the docs site builds
this up step by step, with a live form to try at each one. The
[Actions guide](https://tebinraouf.github.io/tileloom/storybook/?path=/docs/guides-actions--docs)
in Storybook has the details, and the
[form tile stories](https://tebinraouf.github.io/tileloom/storybook/?path=/story/dashboard-form-tile--default)
show each state.

## Documentation

- [Website with live demos](https://tebinraouf.github.io/tileloom/)
- [Example apps](examples/) for the setups under [Works with](#works-with), each one a complete
  app you can copy
- [Storybook](https://tebinraouf.github.io/tileloom/storybook/)
- [Roadmap](ROADMAP.md)
- [Design decisions](docs/decisions.md)
- [Core API overview](docs/core-types.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

An API reference will be added before 0.1.0, once the API is settled.

## Getting help

- Have a question, or not sure tileloom fits what you're building?
  [Ask in GitHub Discussions](https://github.com/tebinraouf/tileloom/discussions).
- Found a bug or want a feature?
  [Open an issue](https://github.com/tebinraouf/tileloom/issues).
- Found a security problem? Follow the [security policy](SECURITY.md) and don't open an issue.

## Stability

tileloom is 0.x, and its API can still change. What you can count on:

- **A minor version can change the API.** When one does, the changelog says what changed and how
  to move your code over. A range like `^0.9.0` only takes 0.9.x releases, so a minor version
  reaches you when you ask for it.
- **A saved dashboard always migrates forward.** JSON saved by an older version loads in every
  newer one: `loadDashboard` and `<Dashboard>` upgrade it as they read it.
- **Releases go out on Tuesdays and Fridays (UTC).** A fix for a security vulnerability in a
  published version is released at once.

1.0 comes when all three of these are true:

1. All four example apps build and pass their browser test in CI.
2. Every page in the [site plan](docs/site-plan.md) is live.
3. Four weeks have passed with no breaking change to the public API or the dashboard JSON.

## Changelog

Each package has a `CHANGELOG.md`, generated from changesets on every release, and each release
is published on the [GitHub Releases](https://github.com/tebinraouf/tileloom/releases) page.

## License

[MIT](LICENSE)
