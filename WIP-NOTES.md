# WIP: Forms and actions, "Use your own inputs" section

Why: 0.10.0 shipped `<Dashboard inputComponents>`, and the Forms and actions page still said
"You can't swap in your own input components". This is a fix to an existing page, not a new one.

Files: `apps/playground/src/docs/examples/actions/inputs.tsx` and `Step4.tsx` (new),
`pages/ActionsPage.tsx` (new section `#own-inputs`, a row in the "What the form shows" table,
the limits bullet), `registry.ts` (keywords).

## Done

- Draft builds, typechecks, lints; `pnpm verify` passed before round 1 fixes.
- Every "try this" step checked in the built site with Playwright, and the page followed in a
  scratch Vite app with packed tarballs (builds, runs, no console output).
- docs/site-plan.md updated.
- Reviewer round 1 (of 3) completed the page end to end, nothing blocking. Fixed: the
  `controlProps` focus claim; "three changes" undercount; format checked only on submit; bound
  inputs never use a number/format component; invalid ring is now a box shadow so the focus
  outline shows; stepper comment about whole numbers; added the wizard step (KPI, Decimal places).
  Known and already in ROADMAP.md: the submit button ignoring a click while a field message shows
  (the page's steps use Enter).

## To do

- Reviewer round 2, then squash to main, `pnpm verify`, Pages check, delete this branch.
