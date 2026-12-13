---
'@tileloom/react': minor
---

`inputComponents` now also draws the filter bar and the text and number boxes of the Edit
filters and dashboard settings dialogs. No code change is needed. In the filter bar, `text`,
`number` and `select` draw those filter types and `date` draws each end of a date range. A
dropdown filter's component gets the options' visible texts as its choices, and tileloom maps
the chosen text back to the option's value. The bar renders with tileloom's inputs first and
switches after the page loads, never while someone is typing in it.
