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
