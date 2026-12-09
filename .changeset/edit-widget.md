---
'@tileloom/core': minor
'@tileloom/react': minor
---

Change a widget after adding it. In edit mode each tile has an edit button that reopens the wizard filled in from the widget: its type, data sources, params (fixed values and bindings), title and options. Saving replaces the widget in place, keeping its id and position, and undo reverts it. Settings the wizard has no input for are kept while the type stays the same. Core adds `replaceWidget`. New labels: `editWidget`, `editWidgetTitle` and `widgetUpdated`.
