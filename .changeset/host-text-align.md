---
'@tileloom/core': patch
'@tileloom/react': patch
'@tileloom/widgets': patch
---

The dashboard no longer takes its text alignment from the page. A page that centers its text,
like the Vite starter's `#root`, used to center tile titles, numbers and the wizard. `.tl-root`
now sets `text-align: start`, at zero specificity, so it follows `dir="rtl"` and a host can still
set its own on `.tl-root`. A custom widget that relied on inheriting the page's alignment now
starts its text at the reading edge; give it a `text-align` of its own to keep the old look. The
table widget's text column headers use `text-start`, so they match their cells in a
right-to-left page.

`deriveLayout` scales both edges of a tile on grids of 6 or more columns, so a row that fills the
`lg` grid fills the `md` and `sm` grids too. Before, a dashboard 997 to 1200px wide could stop
one column short of the toolbar's right edge. Grids under 6 columns and stored layouts are
unchanged.
