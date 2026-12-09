---
'@tileloom/react': patch
---

Load the add-widget wizard and TanStack Form only when edit mode starts. View-only dashboards no longer download them. This applies to the ESM build; the CommonJS build is still one file.
