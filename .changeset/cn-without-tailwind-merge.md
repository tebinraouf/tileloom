---
'@tileloom/react': patch
---

`@tileloom/react` no longer depends on tailwind-merge. A Vite app with one KPI tile now builds to a first file of about 438 kB instead of 469 kB, and nothing on screen changes. If you pass `tl:` classes in `<Dashboard className>`, which was never supported, one that clashes with the dashboard's own classes is now kept next to it instead of replacing it. Use your own class names there.
