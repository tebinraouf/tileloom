# WIP: Forms and actions, host inputs in the filter bar (host-inputs-filters)

Fix for docs that no longer match the code: 73526c2 made `inputComponents` draw the filter bar
and the text/number boxes of Edit filters and dashboard settings. The Actions page said they
keep the built-in inputs. Unreleased (changeset `host-inputs-in-filters`, next is 0.11.0), so
the page says 0.11.0 and that 0.10.0 keeps tileloom's inputs in the bar.

Done:

- New H2 "Draw the filter bar with your inputs" (`own-inputs-in-filters`) after "Use your own
  inputs": Step5 demo (Step4 + Region select filter with default + `select: PillSelect`),
  `examples/actions/select.tsx`, walkthrough, table of filter type -> key, notes.
- Removed the stale sentence.

Todo: reviewer round 2, site-plan.md note, squash.

Scratch project (Vite + pnpm pack tarballs): built and ran as the page says.

Round 1 (completed the section; table and bullets checked against HostFilter.tsx). Fixed:
select.tsx comment said clearing a filter shows every region (tiles wait instead; label now
"None"); the default/null bullet is now about dropdown filters only (text and number differ);
0.10.0 sentence names Edit filters and settings dialogs (wizard already used the map); step 2
says new orders go to North; step 1 mentions the disabled "Choose…" line. Not ours: possible
scripted-focus "Required" on a filled Product (low confidence, also in demo 1).
