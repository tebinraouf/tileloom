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

Todo: reviewer round 1, pnpm verify, squash to main.

Review rounds: 0 so far.
