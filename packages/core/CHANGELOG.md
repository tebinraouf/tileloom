# @tileloom/core

## 0.2.0

### Minor Changes

- eaed3cd: Set the dashboard's title and refresh interval from edit mode. The edit toolbar has a Dashboard settings button that opens a dialog with the title and an auto-refresh picker, from Off to every hour. Saving the dialog is one undo step and reaches `onChange` and `onSave` like any other edit, so there are no new props. The dashboard JSON gains an optional top-level `refreshInterval`, in seconds and at least 5, which is the default for widgets that don't set their own; a widget's own interval still wins. Core adds `updateDashboardSettings` and the `DashboardSettings` type. New labels: `dashboardSettings`, `dashboardTitle`, `autoRefresh`, `autoRefreshHelp`, `autoRefreshOff`, `autoRefreshEvery` and `dashboardSettingsUpdated`.

  If your app already stores its own top-level `refreshInterval` on a dashboard, it is now validated: a value that isn't a number of 5 or more fails to load.

## 0.1.1

No changes in this release.

## 0.1.0

### Minor Changes

- 57a924c: Add the versioned dashboard schema with `validateDashboard`, `createDashboard`, `migrateDashboard` and `loadDashboard`, and `executeQuery`, which resolves context bindings, validates params and tags the result with its shape.
- 6131241: Derived layouts keep tiles at least two columns wide and keep each tile's column on grids of six or more columns, so dashboards stay readable on phones. `findFreeSpot` takes an optional starting row.
- f521acd: Add `describeFields` (from `@tileloom/core/forms`), which turns a Zod or Zod Mini object schema into flat form fields (text, number, checkbox, select) for generated forms, and `addWidget` and `nextWidgetId` for adding a widget to a dashboard and placing it in every stored layout.
- b5ddde3: Add layout helpers: `deriveLayout`, `layoutForBreakpoint`, `findFreeSpot`, `addToLayout` and `removeFromLayout`.
- c0a1f78: Add data source and widget type definitions with registries, and context bindings: `bind('customerId')` in a widget's params reads the value from the dashboard's `context` when the query runs, with optional defaults and a list of every missing key.
- d8a8417: Add the result shapes data sources return (`scalar`, `series`, `table`), their Zod schemas, and `validateResult`, which reports every cell or point that doesn't match its declared type.
- 321a101: Add edit mode. Press Edit to drag tiles by their handle, resize them from the corner and remove them, then Save (calls `onSave`) or Cancel. `mode`, `defaultMode`, `onModeChange`, `canEdit` and `onChange` control it. Core adds `updateLayout` and `removeWidget`.
- 39e8ad6: Change a widget after adding it. In edit mode each tile has an edit button that reopens the wizard filled in from the widget: its type, data sources, params (fixed values and bindings), title and options. Saving replaces the widget in place, keeping its id and position, and undo reverts it. Settings the wizard has no input for are kept while the type stays the same. Core adds `replaceWidget`. New labels: `editWidget`, `editWidgetTitle` and `widgetUpdated`.
- b86be8d: First release. Register your data sources and widget types, render a `<Dashboard>`, and let people edit it: move and resize tiles with the mouse or keyboard, add widgets through the wizard, bind parameters to values from your page, and save the dashboard JSON wherever you like. `@tileloom/widgets` adds a KPI card, line and bar charts, a table and a list.
- 25de84b: Tiles get a refresh button, an empty state, and error messages with a Try again button. Invalid widget options get their own message. Core adds `isEmptyResult`.
- e97fd63: Bind widget params to context from the add-widget wizard. Pass `contextSchema` to `<Dashboard>` and the wizard lets each param take a matching context key instead of a fixed value, saving it as `{ "$ctx": key }`. Core adds `bindableKeys` to `@tileloom/core/forms`. New labels: `valueSource`, `fixedValue`, `contextValue` and `boundToContext`.
