# WIP: Next.js guide (nextjs, F1)

Started 2026-12-14 18:40 UTC. Page: `apps/playground/src/docs/pages/NextPage.tsx`, F1 in
docs/site-plan.md. Modelled on the Vite guide (F4).

Done:

- Example files in `apps/playground/src/docs/examples/next/` (route.ts, sales.ts, step1/,
  step2/ with an in-memory dashboard store and a server action). `next-server.d.ts` declares
  `connection()` so the playground typecheck covers them.
- Scratch: `npx create-next-app@latest my-app --yes` (16.5.1: cacheComponents on, Tailwind 4,
  no src/) + packed 0.10.0 tarballs. Step 1 and step 2 build, run in dev and `next start`;
  add bar chart, Save, reload keeps it. Without `<Suspense>` the build fails ("uncached or
  runtime data during prerendering"); without `connection()` the page is static (starter baked in).

- Page written (NextPage.tsx), meta + registry + FRAMEWORKS guide, Next links on Frameworks
  and Vite, site-plan (status, note, Done). Is it for you sentence fixed. CodeBlock label wraps;
  long H3 path wraps (page was 376px wide at 360). Built with PLAYGROUND_BASE=/tileloom/, deep
  link 200 with own title, no console errors at 1280 light and 360 dark.

pnpm verify passed; Storybook builds.

Round 1 (completed the page end to end from npm 0.10.0: example steps incl. viewer, all three
steps, build + start keeps the save, three troubleshooting errors reproduced, links 200, XSS
escaped, no secrets, 360px fine, contrast AA). Fixed: dev shows 4 /api/sales requests, 2
aborted (StrictMode) - reworded; "above import './globals.css'" didn't match the starter's
double quotes - now "the line that imports ./globals.css"; added the [ECharts] dev warning to
troubleshooting. Left: the demo's user select is cut at 360px (shared ExampleDashboard, same on
Vite and Frameworks); Storybook 404 only because the local copy has no storybook.

Round 2 (completed the page end to end; dev and prod request counts, all four troubleshooting
errors reproduced, links 200, 360px, XSS escaped, no secrets). Fixed: a new create-next-app
opened at 127.0.0.1 leaves tiles on Loading (Next blocks dev resources) - step 2 names
localhost:3000 and a troubleshooting entry explains it (checked in scratch); step 1 says
npm run dev still shows Next's start page; "Create app/api/sales/route.ts"; step 3 says to
leave the bar chart's settings. No round 3: round 2 found no errors that stopped it.

Todo: squash to main.

Review rounds: 0 so far.
