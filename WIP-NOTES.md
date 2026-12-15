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

Round 1 (completed every page; all snippets ran from npm 0.11.0; XSS escaped; no secrets).
Fixed: format row said formats are checked on blur (only on submit) and listed the inputs out of
order; #chunk-size now names both cases (ECharts file, or the main file past 500 kB in bigger apps
like Try it 528 kB / Forms 516 kB) with `lazy` for the second; #element-rules no longer claims the
starter has a `button:hover` rule; F5 says the examples accept later 0.x versions. ROADMAP: email
and URL formats not checked on blur. Left: create-vite question wording (site-plan item already),
form summary "Fix 1 field" stays until next submit (ROADMAP already), Storybook 404 locally only.
Round 2 (completed every page; lazy advice verified; sizes match; XSS escaped; no secrets).
Fixed: format row says the format isn't checked as you leave the field; #element-rules says the
h2 rule is in the starter's own index.css. ROADMAP item extended: after submit the format
message goes at the next keystroke while the value is still wrong, and the summary stays. No
round 3: round 2 found no errors that stopped it. Todo: squash to main.
Todo: scratch check of the Actions formats, reviewer round 1, pnpm verify, site build, squash.
