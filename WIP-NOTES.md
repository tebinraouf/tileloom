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
Round 1 reviewer started 2026-12-13.
Todo: reviewer rounds, squash.
