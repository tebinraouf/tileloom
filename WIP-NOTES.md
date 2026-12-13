# WIP: Forms and actions catches up with main (actions-kind)

Started 2026-12-13 18:40 UTC. Page: `apps/playground/src/docs/pages/ActionsPage.tsx`.

Why: two package commits landed after the page was last updated.

- 2ffce8c `InputProps.kind` (0.11.0, unreleased): new H2 "One component for several field types"
  (`one-component`), after the filter bar section. Sixth demo `Step6.tsx` (Step5 + Note text
  field, `BoxInput` under `text` and `number`, taller form tile) and `box-input.tsx`.
- 29ccc0e decision 193 (field message clears while typing, first click lands): first section's
  steps now fix the quantity, watch the message go, and click Create order (was Enter).
  onBlur bullet mentions re-checking on each change.

Done: draft, typecheck, prettier, walked demo 6 in Playwright (message, click, row, Edit filters).
Scratch project (Vite react-ts + pnpm pack tarballs, Step6 files): tsc -b, build, demo steps all pass.
site-plan.md updated (notes + Done entry).
Round 1 (completed the page; scratch build passed at every App.tsx; XSS escaped). Fixed:
Note's `.max(30)` wasn't checked on blur and showed Zod's raw text (dropped from the example,
ROADMAP item added); "Run it" now says which two sections need 0.11.0. Left: version labels
(packages are 0.10.0 until the release); table cut off at 360px (scrolls inside the tile, as in
every demo).
Round 2 (completed the page; all six App.tsx compiled; npm 0.10.0 fails at props.kind as the
page says). No page fixes needed. Added to ROADMAP: submit button's focus ring invisible (added
to the focus ring item), stale "Fix 1 field to continue." status. Storybook links 404 only on
the dev server; check in the built site.
Todo: build checks, squash (no round 3 needed: round 2 found no page errors).

**DONE.** Squashed onto main as bf5da90 on 2026-12-13. The branch could not be deleted from the
scheduled run (the delete was refused). Nothing here is left to do: delete this branch, and do
not continue it.
