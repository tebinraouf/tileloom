---
'@tileloom/react': minor
---

Add `<Dashboard>` in view mode. It renders saved dashboard JSON on a responsive grid, runs each widget's queries through TanStack Query (`useWidgetData`), shows loading, waiting-for-context and error states, and keeps widgets of unknown types as placeholders. Widget types are written with `defineWidgetType`, and every string can be changed through `labels`.
