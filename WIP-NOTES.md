# WIP: Is tileloom for you? (is-it-for-you)

Started 2026-12-14 12:35 UTC. Page: `apps/playground/src/docs/pages/IsItForYouPage.tsx`, F5 in
docs/site-plan.md. Placed second under Get started.

Done: draft, meta + registry entries, typecheck, prettier, site-plan (status, note, Done entry).
Walked the demo's three steps in Playwright (Edit -> Add widget -> Cancel/Save; viewer sees
"Your account can't use this form." and no Edit). Scratch: the degit command for examples/vite
installs and `npm run dev` serves 200; new Vite app with packed tarballs: KPI only 536.64 kB /
163.44 kB gz, KPI+line 1,064 kB / 343.60 kB gz (React included).

Review rounds: 0 so far.

Todo: reviewer round 1, pnpm verify, site build + deep link check, squash to main.

Round 1 (completed the page: demo steps, all links, terminal command, XSS escaped, axe 0
violations light/dark, 360px OK). Fixed: peer deps sentence ("apart from each other"); widget list
says which package has which (form tile is in @tileloom/react); demo step 2 says "the widget
types your app registered" (demo registers KPI, line, list, form only); non-React row names a
dashboard or charting library for the reader's framework first. ROADMAP: examples' `>=0.8.2 <1`
range contradicts the Stability promise; wizard starts a context-provided param on "A value set
here". Left: comparison table is cramped at 360px (scrolls inside, like every table).

Round 2 (completed the page; command, links, claims vs npm, XSS, axe all fine). Fixed: lead
says the three things to try are under the demo; step 2 says the demo keeps saves in memory;
context bullet warns the wizard starts on a fixed value (ROADMAP item from round 1); stability
bullet says to ask for `^0.10.0` and that the examples accept any 0.x; sizes 163/344 kB as
measured; @tileloom/react brings core. No round 3: round 2 found no errors that stopped it.
