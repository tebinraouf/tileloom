---
'@tileloom/widgets': minor
'@tileloom/react': minor
---

Add the line chart (`@tileloom/widgets/line`), drawn with ECharts' SVG renderer and imported from its own entry point so other apps never load ECharts. It takes series results on a date, number or category axis, with up to three dashed comparison lines, and gives screen readers a table of the values. Charts take their colors from the new `--tl-chart-1` to `--tl-chart-5` tokens, which the shadcn presets map to shadcn's chart colors. Widgets now get the same parsed options object until the options change, so their memos hold across renders.
