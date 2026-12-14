---
'@tileloom/widgets': minor
---

Line and bar charts now download ECharts when the first chart of their kind draws, instead of with the rest of your app. A Vite app with a KPI tile and a line chart now shows the dashboard after a first file of about 545 kB instead of 1,063 kB, and the chart follows when ECharts arrives. If that download fails, the chart says "Couldn't show this chart. Reload the page to try again." Translate it with the new `chartFailed` label. Importing `@tileloom/widgets/line` or `/bar` no longer registers ECharts parts globally. If your own code draws `lineChartOption` or `barChartOption` with `echarts/core`, register `LineChart` or `BarChart`, `GridComponent`, `LegendComponent`, `TooltipComponent` and `SVGRenderer` with `use()` yourself. In your own tests, the chart's drawing appears after an `await`.
