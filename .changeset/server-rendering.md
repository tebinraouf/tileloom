---
'@tileloom/react': minor
---

`<Dashboard>` now renders on the server and hydrates without an error, a warning or a mismatch, on React 18 and 19. The HTML has the title, the filter bar and every tile frame in its place showing "Loading"; data sources, actions and widget components run in the browser only. There is no new prop and no width to pass: until the dashboard has measured itself, CSS places the tiles where the grid then puts them, so an app that renders only in the browser also loses its first frame laid out for 1280px.

Also fixed: in a right-to-left page the grid's tiles were pushed off screen.

What a host page might notice: `.tl-root` is now a size container (`container-type: inline-size`), so the dashboard needs a parent that gives it a width. The filter bar's one-column layout comes from a container query on the new `tl-filters` class, and its Reset button is no longer wrapped in a `<div>`. Moving a tile with the arrow keys uses code that downloads with the add-widget wizard when editing starts.
