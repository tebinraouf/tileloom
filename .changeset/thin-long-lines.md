---
'@tileloom/widgets': patch
---

The line chart draws long lines quickly. A line with more than 1,000 points is thinned to 1,000
with Largest-Triangle-Three-Buckets, which keeps its shape, its spikes and its gaps. A line of
10 million points used to crash the tab and now paints in about 0.2 s; one of a million used to
freeze the page for 8 s and now takes about 60 ms. The screen-reader table lists the thinned
points.
