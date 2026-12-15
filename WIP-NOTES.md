# WIP: docs match 0.11.0 (v0-11)

Started 2026-12-15 00:35 UTC. Not a new page: an update of existing pages now that 0.11.0 is
released (core and react on npm at 00:34; widgets 0.11.0 was NOT on npm yet at 00:40, the
Release workflow made the GitHub release only).

Done:

- Try it, Variables, Actions: dropped the 0.10.0 sentences (index.css step, short row).
- Actions: dropped the "needs 0.11.0" paragraphs (intro, filter bar, kind); format row in
  "What the form shows" says email/URL/date inputs; Edit filters list says Type/Default use
  select and default dates use date, Choices and Auto-refresh stay built-in, type="button";
  "What actions don't do" says no file input and no date-and-time input.
- Vite: index.css step; troubleshooting: centered/short-row/big-title replaced by
  #element-rules; #chunk-size rewritten with sizes measured with packed 0.11.0 tarballs
  (step 2: main 448/140 gz, ECharts 518/176 gz own file, warns; step 3: ECharts split, no warning).
- F5: KPI-only 136 kB gz (measured), ^0.11.0.
- site-plan notes + Done entry.

Review rounds: round 1 started 00:55 UTC.
Todo: scratch check of the Actions formats, reviewer round 1, pnpm verify, site build, squash.
