---
'@tileloom/widgets': patch
---

The KPI card and the line and bar charts now read correctly in a right-to-left page
(`dir="rtl"`). The KPI card showed `7.4%+`, `1,200-` and `errors 42`; it now shows `+7.4%`,
`-1,200` and `42 errors`, with the arrow still at the start of the line. Chart labels no longer
sit on top of the plot. Time still runs left to right, and the legend moves to the top right.
Series names and categories from your data keep their own reading order in any page.

Each number in the KPI card is now in a `<bdi>` element, and so is the text of your
`comparedTo` and `ofTarget` labels, with the numbers they place in a `<bdi>` inside it. The text
is the same, but a test that does `getByText('vs 1,000 orders')` may need to check the element
with `toHaveTextContent` instead.

`lineChartOption` and `barChartOption` now return series names, string categories and the axis
name wrapped in the invisible characters U+2068 and U+2069 (FSI and PDI). If your code finds a
series by name in the option or in ECharts, for example with `dispatchAction({ name })` or
`legend.selected`, wrap the name the same way: `` `\u2068${name}\u2069` ``.
