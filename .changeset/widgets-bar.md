---
'@tileloom/widgets': minor
---

Add the bar chart (`@tileloom/widgets/bar`), on its own entry point like the line chart. Series become side-by-side or stacked bars, vertical or horizontal, on a category axis that starts at zero, with the same colors, number formats and screen-reader table as the line chart. `createBarWidget` takes your own labels and locale. The line chart's `LineLabels` is now the shared `ChartLabels` type, kept under its old name too.
