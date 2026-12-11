---
'@tileloom/react': patch
---

A Next.js server component can now import `<Dashboard>` from `@tileloom/react` when the app
builds with webpack (`next build --webpack`). The package used to re-export `@tileloom/core`
with `export *`, which webpack rejects in a client module with "unsupported to use "export \*"
in a client boundary". It now names each re-export. Nothing you import changes.
