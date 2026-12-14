# WIP: Host element CSS loose ends (decision 194)

Status: engineer round 1 done (deviation: Dashboard.tsx passes resizeConfig { enabled: false, handles: [] } outside edit mode so view-mode RGL handle spans are not rendered). Next: review round 1.

## Design spec

- Problem: AppNav links (packages/app/src/react/AppView.tsx, Link in ui.tsx) are reverted by decision 194's `all: revert-layer` to the browser default (blue #0000EE, underlined), in light and dark, ~2:1 contrast in dark. The CRM smoke compares before/after host CSS, both wrong, so it passes.
- Fix: add `tl:text-inherit tl:no-underline` to the nav link classes. Not `tl-link`. Hover (`tl:hover:bg-accent`) and current page (`tl:bg-accent tl:font-medium`, aria-current="page") unchanged. Keep the browser focus ring (no outline reset). :visited purple overridden by inherit, intended.
- CRM smoke (apps/crm/smoke.mjs, manager deals-page hostElementCss call): keep ['navigation link', Pipeline]; add an absolute check while starter CSS is on: for Pipeline and Deals (current), computed color equals nav parent's color and is not rgb(100,108,255) or rgb(0,0,238); text-decoration-line none; Pipeline font-weight 400, Deals 500. Step text: "nav links take the page's text color, not the page's link style".
- docs/decisions.md decision 194 "Left out" bullet: "...which still reaches the grid and the drop placeholder (the tile frames and resize handles have a `tl:` class)." Add a short note for the nav-link fix.
- scripts/examples/host-css.mjs unmarked(): drop `.react-resizable-handle` from the filter; comment bullet "react-grid-layout's grid: the tiles inside have the class."
- Keyboard/RTL/narrow: unchanged. Public API: none.
- Patch changeset for @tileloom/app and @tileloom/react (styles.css gains the utilities): "The app's navigation links take your page's text color again instead of the browser's blue, underlined link style."
- Size: @tileloom/app/react at ~8,449 B of 8.5 kB. Do not raise budgets; record before/after.
- Left out: button-style focus ring on nav links, hover text color, responsive sidebar, tl: class on drop placeholder, tl-link changes, new stories.
