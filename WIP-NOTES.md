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

Todo: reviewer round 3, site-plan.md note, squash.

Scratch project (Vite + pnpm pack tarballs): built and ran as the page says.

Round 1 (completed the section; table and bullets checked against HostFilter.tsx). Fixed:
select.tsx comment said clearing a filter shows every region (tiles wait instead; label now
"None"); the default/null bullet is now about dropdown filters only (text and number differ);
0.10.0 sentence names Edit filters and settings dialogs (wizard already used the map); step 2
says new orders go to North; step 1 mentions the disabled "Choose…" line. Not ours: possible
scripted-focus "Required" on a filled Product (low confidence, also in demo 1).

Round 2 (completed; all table/bullet claims checked, XSS tried, 0.10.0 claim checked). Fixed:
Stepper overflowed the Edit filters card at 360px (`minWidth: 0` on the row, `width: 0` on the
input; ROADMAP item for the dialog); PillSelect sets `colorScheme: 'light dark'` for the
option popup; link to Filters and variables; App.tsx note mentions new imports; date range
never uses `text`; "waits while focus is in the bar"; note that the demo runs the new code. Not
ours: lost click on Create order after a field message (already in ROADMAP).

Round 3 (completed, light/dark/360px, dialog fits). Fixed: removed `colorScheme` from
PillSelect (it inherits the page's; the explicit one could open a dark list in a light app).
Left: version-number note (packages are 0.10.0 until the release bumps them).

**DONE.** Squashed onto main as d14b7cf on 2026-12-13. The branch could not be deleted from the
scheduled run (the delete was refused). Nothing here is left to do: delete this branch, and do
not continue it.
