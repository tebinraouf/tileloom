# CRM

A CRM built with `@tileloom/app` on TanStack Start: contacts, companies, deals, an activity log
and a pipeline dashboard, over a million seeded deals, for a manager and a viewer.

The app is two files:

- [`src/app.ts`](src/app.ts), the spec: the pages, what each one lists or shows, the shared
  Owner and Stage filters, and the navigation. TypeScript checks every name in it against the
  catalog.
- [`src/entities.ts`](src/entities.ts), the catalog: the five entities and the Mark as won
  action. Each entity's source calls a server function.

The rest is the host app. [`src/records.functions.ts`](src/records.functions.ts) answers each
list, read and write on the server, checks the input and the role, and holds a page of rows at
most. [`src/server/db.ts`](src/server/db.ts) stands in for a database. `src/routes/__root.tsx`
mounts the app, and [`src/app-router.ts`](src/app-router.ts) adapts TanStack Router to it.

```sh
pnpm build                       # from the repository root: builds the packages
pnpm --filter crm dev            # http://127.0.0.1:3100
DEMO_USER=viewer pnpm --filter crm dev
pnpm --filter crm build && pnpm --filter crm smoke
```

`DEMO_USER` is `manager` (the default) or `viewer`, `DASHBOARD_FILE` is where the pipeline
dashboard is saved (`data/pipeline.json`), and `CRM_DEALS` seeds fewer deals. The smoke test
drives the built app in Chromium as both users and fails on a console error or a failed step.

This lives in `apps/` and not `examples/` because `@tileloom/app` isn't on npm yet, and an
example installs from npm.
