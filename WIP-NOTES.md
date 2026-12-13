# WIP: Frameworks page, server data (frameworks-server-data)

Fix for docs that no longer match the code: since 7ef6738 the Next.js and TanStack Start
examples fetch tile data on the server, but the Frameworks page said all three server-rendered
examples fetch in the browser.

Done:

- "What differs" table: "Tiles get data from" for Next.js and Start names the first load.
- "What tested means": the smoke test's scripts-off check.
- After the viewer step: the View Source check for Next.js and Start.
- New H3 "Data in the first response" (moved out of the "In all four" list).
- site-plan.md note about dashboardQueries updated.

Review rounds: 0 so far.

Round 1 (reviewer followed Next.js and Start examples; claims held). Fixed: the section is now
an H2 so it is in "On this page"; it names the three data tiles and says the form tile still
shows Loading; "Run an example" points to each README for another port. Not fixed here: deep
links answer 404 (the shell improvement already in site-plan.md).

Round 2 (TanStack Start followed; claims held). Fixed: the three port-3000 examples say "the
address the terminal prints"; "Run an example" gives `npm run dev -- --port 3001`; the chart is
described as its data table in the HTML, drawn by scripts; links to both server/data-sources.ts
copies. Left: command blocks clip at 360px until scrolled (shared Code component, pre-existing).

**DONE.** Squashed onto main as 605c198 on 2026-12-13. The branch could not be deleted from the
scheduled run (the delete was refused). Nothing here is left to do: delete this branch, and do
not continue it.
