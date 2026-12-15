# @tileloom/core

## 0.11.0

### Patch Changes

- c4d484d: The dashboard no longer takes its text alignment from the page. A page that centers its text,
  like the Vite starter's `#root`, used to center tile titles, numbers and the wizard. `.tl-root`
  now sets `text-align: start`, at zero specificity, so it follows `dir="rtl"` and a host can still
  set its own on `.tl-root`. A custom widget that relied on inheriting the page's alignment now
  starts its text at the reading edge; give it a `text-align` of its own to keep the old look. The
  table widget's text column headers use `text-start`, so they match their cells in a
  right-to-left page.

  `deriveLayout` scales both edges of a tile on grids of 6 or more columns, so a row that fills the
  `lg` grid fills the `md` and `sm` grids too. Before, a dashboard 997 to 1200px wide could stop
  one column short of the toolbar's right edge. Grids under 6 columns and stored layouts are
  unchanged.

## 0.10.0

### Minor Changes

- 1ed28c4: Fetch widget data on the server. `dashboardQueries` in the new `@tileloom/core/queries` entry
  lists a dashboard's requests with their query keys, and `<Dashboard>` now shows data that is
  already in the `queryClient` you pass on its first render, including on the server. Widget
  components can therefore render on the server when their data was prefetched, so one that reads
  `window` or `document` should do it in an effect.
- c894bf3: Use your own input components in generated forms. `<Dashboard inputComponents>` takes a map
  from a field type (`text`, `number`, `boolean`, `select`) or a format named in the schema to a
  component, and the form tile and the add-widget wizard draw their fields with it. tileloom
  still renders each label, help text and error, and checks every value as before. The types
  `InputComponents`, `InputProps`, `InputValues` and `FormField` are exported from
  `@tileloom/react`. In `@tileloom/core/forms`, `describeFields` now reports a field's `format`,
  read from `.meta({ format })` or from a string schema such as `z.email()` or `z.iso.date()`.
  In a form tile, Enter no longer submits when the key press was already handled
  (`defaultPrevented`), when its target is an expanded control, or when it comes from a popup
  rendered outside the tile.

### Patch Changes

- fb4224b: The npm descriptions and keywords now say what each package is for. The `@tileloom/core` and
  `@tileloom/react` READMEs link to the docs, the stability policy and GitHub Discussions, and
  react's also links to the frameworks with a tested example app. The `@tileloom/widgets` README
  links to GitHub Discussions. No code changes.
- b444397: The built files end with one `//# sourceMappingURL` comment. They used to end with two identical
  ones, because the build's tree-shaking step and tsup each wrote one. The source maps are
  unchanged, and nothing you import changes.

## 0.9.0

No changes in this release.

## 0.8.2

### Patch Changes

- 1548d4e: The Storybook guides for data sources and dashboard variables showed four tables as raw pipe
  text. They are lists now, like the one in the actions guide. No code changed.

## 0.8.1

### Patch Changes

- 68549f2: Three fixes to `@tileloom/core/actions`. `ActionOutcome` now lists `invalid` and `rejected` as
  separate members, so an if/else chain over `outcome.status` narrows to `never` at the end; the two
  keep the same fields and existing code compiles unchanged. `runAction` called without options, or
  without an action, resolves to `error` with a `TypeError` instead of rejecting. A `success`
  outcome carries its own copy of `invalidates`, so changing that list no longer changes what later
  runs of the action refetch.

## 0.8.0

No changes in this release.

## 0.7.0

### Minor Changes

- 0191adc: Add the form tile: a widget that runs one of your actions from a dashboard. Pass the actions to `<Dashboard actions>` and add `formWidget` to `widgetTypes`.

  - The form is generated from the action's `inputSchema`, with a text field, number field, checkbox or select per input. It checks the fields, asks first when the action has `confirm`, calls `run`, and afterwards refetches every tile that reads a data source in `invalidates`.
  - An `ActionError` shows its message above the button and its field messages under the fields. Anything else that is thrown shows a generic message with Try again, and never the error's own text.
  - An input can be bound in the tile's `options.inputs` to `{ "$ctx": key }` or `{ "$var": name }`. A bound input is shown read-only, and the viewer can't change what is sent for it. The wizard's second step picks the action and where each input comes from.
  - Actions never run in edit mode. The tile shows a disabled preview there.
  - `@tileloom/react` now re-exports `@tileloom/core/actions` (`defineAction`, `ActionError`, `runAction` and the types), and exports `formWidget` and `FormOptions`. `Labels` has 21 new keys for the form's text.
  - In `@tileloom/core`, `createWidgetTypeRegistry` accepts a widget type with no input slots. It used to throw for one. A tile without queries has no refresh button.

  Registering an action is not access control: `run` must still check permission on the server. Dashboard JSON needs no new version. The tile loads in its own chunk, only on dashboards that show one.

## 0.6.0

### Minor Changes

- 822e48d: Add an actions registry, at the new entry point `@tileloom/core/actions`. An action is the write counterpart of a data source: a host registers `{ id, name, inputSchema, run }`, and tileloom calls `run` only with input that passed the schema.

  - `defineAction(definition)` infers `run`'s input type from `inputSchema`. A definition can also list the data source ids it changes (`invalidates`) and ask for confirmation first (`confirm: true`, or a string with the question).
  - `createActionRegistry(actions)` returns the same registry shape data sources use. An empty or duplicate id, a missing `run` or a malformed `invalidates` throws when the registry is built.
  - `runAction({ action, input, context, signal })` validates the input, calls `run` and never rejects. It resolves to `success` (with `data` and `invalidates`), `invalid` (the schema refused the input and `run` was not called), `rejected` (`run` threw an `ActionError`), `error` (anything else was thrown) or `aborted`. `invalid` and `rejected` both carry `formErrors` and `fieldErrors`, keyed by dot path.
  - `ActionError(message, fieldErrors)` is what `run` throws to refuse an input with messages for the viewer.

  This is the core half only. No widget runs an action yet, dashboard JSON is unchanged, and `@tileloom/core` and `@tileloom/react` don't re-export the new entry point. The form tile that uses it comes in a later release.

## 0.5.0

### Minor Changes

- 94e6ef4: Bind a widget's params to dashboard variables in the wizard. On the data step, the "Where … comes from" picker now lists the dashboard's variables after the context keys, as "The Region filter", or "The Period filter's start date" and "end date" for a date range. A text param takes text and select variables and either end of a date range, a number param takes number variables, and a select param takes select variables whose options it all accepts. Picking one saves `{ "$var": "region" }`.

  A param that was bound to a variable in code used to be left out of the wizard. It now appears with its variable picked. Left alone, it is saved as it was, with its `default`. A binding to a variable the dashboard no longer has, or one that no longer fits the param, is shown as not available and kept until the author picks something else.

  `@tileloom/core/forms` adds `bindableVariables(param, variables)`, the matching rule behind the picker, and the `BindableVariable` type.

  Things to check when upgrading:

  - `Labels` has seven new keys (`variableValue`, `variableDateFrom`, `variableDateTo`, `variableUnavailable`, `boundToVariable`, `boundToVariableWaits`, `boundToUnavailableVariable`). The `labels` prop is partial, so nothing breaks, but a translated app shows the English defaults until it adds them. An object typed as the full `Labels` needs the new keys to compile.
  - Variables are still declared in the dashboard JSON. A dialog for adding and editing them is planned.
  - The wizard can't set a binding's own `default` yet. A param bound in the wizard to a number, select or date range variable without a declared default makes its tile wait until a viewer sets the filter, and the wizard says so.

## 0.4.0

### Minor Changes

- b2732fc: A filter bar that sets dashboard variables. A dashboard that declares `variables` now shows one control per variable above its grid: a text or number input, a select, or two date inputs for a date range. Typed changes apply 400 ms after the last keystroke, on Enter or on blur, and a select applies at once. The tiles bound to the changed variable refetch, and "Reset filters" puts every variable back to its declared default. A dashboard without variables looks the same as before.

  `<Dashboard>` has two new optional props for keeping filters in a URL or in storage. `initialVariables` gives starting values by variable name. It is read once on mount, and a name the dashboard doesn't declare or a value that doesn't fit its variable is ignored. `onVariablesChange` is called when a viewer changes a filter, with every variable that has a value; passing that object back as `initialVariables` gives the same filters again. Filter values are never written into the saved dashboard.

  Core adds `isVariableValue(variable, value)`, which says whether a value is one the variable can hold.

  Things to check when upgrading:

  - `Labels` has eleven new keys for the bar (`filters`, `resetFilters`, `filtersReset`, `filterApplied`, `filterInvalid`, `filterChoose`, `filterDateFrom`, `filterDateTo`, `filterDateSeparator`, `filterDateOrder`, `filterDateIncomplete`). The `labels` prop is partial, so nothing breaks, but a translated app shows the English defaults until it adds them. An object typed as the full `Labels` needs the new keys to compile.
  - A tile whose query params change, through a filter or through `context`, now keeps showing its previous data with the refresh button spinning until the new data arrives. Before, it went back to "Loading".
  - A variable with a `default` can't be emptied in the bar. Declare it without a default if viewers should be able to clear it.

## 0.3.0

### Minor Changes

- dc63a75: Dashboard variables in core. A dashboard can declare `variables` (text, number, select or date range), and a param reads one with `{ "$var": "region" }`, built with `bindVariable('region')`. For a date range, `period.from` and `period.to` give one end. Variables are resolved apart from `context`: `$var` never reads context and `$ctx` never reads a variable. In this release a variable always has its declared default; the filter bar that lets viewers change it comes next. A tile bound to a variable with no value waits and names the variable by its label.

  The dashboard format is now version 2. `loadDashboard` and `<Dashboard>` upgrade version 1 dashboards on load, changing nothing but the version number, and everything saved from now on is version 2. An older tileloom refuses a version 2 dashboard and asks for an upgrade, so upgrade every app that reads your stored dashboards before one of them starts saving.

  Core adds `bindVariable`, `isVariableBinding`, `variableBindingSchema`, `variableDefaults`, `MissingVariableError`, a `variables` option on `executeQuery`, an optional third argument to `resolveParams`, and the types `VariableBinding`, `DashboardVariable`, `VariableValue` and `DateRange`. When `resolveParams` fails, its result now has `missingVariables` next to `missing`. `Dashboard.version` is typed `1 | 2`, so code that writes `version: 1` still compiles. In the wizard, a param bound to a variable is left out of the form and saved back unchanged.

  Things to check when upgrading:

  - A version 1 param that was exactly `{ "$var": "name" }`, with or without `default`, used to be sent to the data source as that object. It is now a variable binding: the dashboard loads with an "Unknown variable" warning and that tile waits, or uses the binding's `default`.
  - If your app stored its own top-level `variables` field on a dashboard, it is now validated as variable declarations, and a value that doesn't fit fails to load.
  - `validateDashboard` checks the current version only. Called directly on a version 1 dashboard it now returns an error that says to use `loadDashboard`, which upgrades first.
  - A test that compares a failed `resolveParams` result with `toEqual({ ok: false, missing })` needs the new `missingVariables: []`.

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
