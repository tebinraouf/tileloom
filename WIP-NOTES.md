# WIP: Forms and actions, "Use your own inputs" section

Why: 0.10.0 shipped `<Dashboard inputComponents>`, and the Forms and actions page still said
"You can't swap in your own input components". This is a fix to an existing page, not a new one.

Files: `apps/playground/src/docs/examples/actions/inputs.tsx` and `Step4.tsx` (new),
`pages/ActionsPage.tsx` (new section `#own-inputs`, a row in the "What the form shows" table,
the limits bullet), `registry.ts` (keywords).

## Done

- First draft builds, typechecks and lints.

## To do

- Check every claim in the section in the browser (stepper stops at 20, Required + red outline,
  edit mode disables, wizard uses the map).
- Scratch project with packed tarballs.
- Reviewer rounds (0 of 3 so far).
- Update docs/site-plan.md (Done list, the note under Guides).
- Squash to main, pnpm verify, Pages check.
