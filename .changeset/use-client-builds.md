---
'@tileloom/react': minor
'@tileloom/widgets': minor
---

The builds now start with `'use client'`, so a React Server Component can import `<Dashboard>` and the widgets without a wrapper file. `@tileloom/core` stays without it and runs on the server. In a server file, import core's functions from `@tileloom/core`, not from `@tileloom/react`. A bundler that rejects `export *` in a client module (webpack in Next.js) still needs your own `'use client'` file around `<Dashboard>`.
