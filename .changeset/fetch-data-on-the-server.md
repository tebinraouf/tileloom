---
'@tileloom/core': minor
'@tileloom/react': minor
---

Fetch widget data on the server. `dashboardQueries` in the new `@tileloom/core/queries` entry
lists a dashboard's requests with their query keys, and `<Dashboard>` now shows data that is
already in the `queryClient` you pass on its first render, including on the server. Widget
components can therefore render on the server when their data was prefetched, so one that reads
`window` or `document` should do it in an effect.
