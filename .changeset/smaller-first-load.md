---
'@tileloom/react': minor
'@tileloom/widgets': minor
---

A dashboard without charts no longer downloads the drag-and-resize grid until someone presses
Edit, and line and bar charts download ECharts when the first one draws. A Vite app with one
KPI tile goes from 537 kB to 468 kB and no longer triggers Vite's 500 kB warning. New labels:
`editLayoutFailed` and the charts' `chartFailed`.
