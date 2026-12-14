---
'@tileloom/widgets': patch
---

The KPI card and the line and bar charts now read correctly in a right-to-left page
(`dir="rtl"`). The KPI card showed `7.4%+`, `1,200-` and `errors 42`; it now shows `+7.4%`,
`-1,200` and `42 errors`, with the arrow still at the start of the line. Chart labels no longer
sit on top of the plot. Time still runs left to right, and the legend moves to the top right.
Series names and categories from your data keep their own reading order in any page.

Each number in the KPI card is now in a `<bdi>` element, including the ones placed by your
`comparedTo` and `ofTarget` labels. The text is the same, but a test that does
`getByText('vs 1,000 orders')` may need to check the element with `toHaveTextContent` instead.
