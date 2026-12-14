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

Todo: write the page, meta + registry + FRAMEWORKS guide, site-plan, reviewer rounds, verify,
squash. Also fold in: Is it for you's "tileloom draws its grid with react-grid-layout"
(decision 197: only edit mode uses it now).

Review rounds: 0 so far.
