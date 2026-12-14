---
'@tileloom/react': minor
'@tileloom/widgets': minor
---

A dashboard no longer downloads the drag-and-resize grid until someone presses Edit, and line
and bar charts download ECharts when the first one draws. A Vite app with one KPI tile goes from
537 kB to 470 kB and no longer triggers Vite's 500 kB warning. At the first Edit the tile
controls appear once the grid has downloaded, and the tiles stay as they are, with what was
typed in a form tile and where a list or table was scrolled to. If the download fails, the
toolbar says so and offers Try again. New labels: `editLayoutFailed` and the charts'
`chartFailed`.
