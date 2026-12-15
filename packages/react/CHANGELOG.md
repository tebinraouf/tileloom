# @tileloom/react

## 0.11.0

### Minor Changes

- f11c38a: In Edit filters, the Type and Default dropdowns now use your `select` input component and the default dates your `date` component. No code change is needed. Like a dropdown filter, the component gets the texts people see as `field.choices`, and tileloom maps the one picked back to its value. A Default dropdown keeps the built-in one while two choices show the same text or one shows none. The Choices box and the dashboard settings' Auto-refresh dropdown stay built-in. If your select renders buttons, give them `type="button"`, since Edit filters is a form.
- 73526c2: `inputComponents` now also draws the filter bar and the text and number boxes of the Edit
  filters and dashboard settings dialogs. No code change is needed. In the filter bar, `text`,
  `number` and `select` draw those filter types and `date` draws each end of a date range. A
  dropdown filter's component gets the options' visible texts as its choices, and tileloom maps
  the chosen text back to the option's value. The bar renders with tileloom's inputs first and
  switches after the page loads, never while someone is typing in it.
- 2ffce8c: Input components get `kind`, the field's type, so a component written for several types can
  `switch (props.kind)` to narrow `value` and `onChange` without a cast.
- 0474466: A dashboard in view mode no longer downloads the code for moving and resizing tiles. It arrives the first time someone presses Edit, and the tiles get their move, edit and remove buttons then. A Vite app with one KPI tile now builds to a first file of about 469 kB instead of 536 kB, under Vite's 500 kB warning. In a right-to-left page the tiles now read right to left from the first paint, whatever sets the direction: `dir` on `<html>` with or without `lang`, or on an element around the dashboard, also after a Vite 8 build.

  Tiles aren't mounted again at the first Edit, so a form keeps what was typed, lists keep their scroll position and nothing is fetched again. A tile's element does leave the page for a moment then, so an `<iframe>` in a custom widget loads again, playing media pauses and CSS animations start over. This still happens when the dashboard measures its width too, as before, so on a page where someone edits it now happens twice. If the download fails, the toolbar says "Couldn't load moving and resizing. Check your connection and try again." with a Try again button. Translate it with the new `editLayoutFailed` label. Pressing Edit or Cancel, or a Save that works, no longer leaves focus on the page's `<body>`: it moves to the button that takes the pressed one's place. In your own tests, the tile buttons of edit mode appear after an `await`.

### Patch Changes

- 6c196ca: `@tileloom/react` no longer depends on tailwind-merge. A Vite app with one KPI tile now builds to a first file of about 438 kB instead of 469 kB, and nothing on screen changes. If you pass `tl:` classes in `<Dashboard className>`, which was never supported, one that clashes with the dashboard's own classes is now kept next to it instead of replacing it. Use your own class names there.
- 29ccc0e: Form tile fixes. A field message now goes as soon as the value is fixed, so the first click on
  the submit button lands. An `ActionError` with no message shows the generic `actionFailed`
  message, without Try again. A repeated message is shown and announced once. A run that ends
  while the dashboard is being edited clears "Working…" from the live region and, after a
  success, resets the form. The wizard shows a saved `$ctx` binding to a key it doesn't offer as
  "The page's shop.id" and keeps it, so `labels.contextValue` may now get a raw key.
- 5373231: Outside edit mode the dashboard no longer draws an unstyled resize handle in each tile, which
  your page's CSS could reach.
- 615728b: Your page's element CSS no longer resizes or restyles the dashboard's own headings, buttons,
  inputs and tables. A page rule like the Vite starter's `h2 { font-size: 24px }` or
  `button:hover { border-color: … }` used to change the dashboard title, the toolbar and the
  wizard, because tileloom's styles are in cascade layers and an unlayered rule beats them. Your
  widgets and input components keep your styles.

  Existing `.tl-root …` rules that restyle tileloom's own elements, like `.tl-root h2 { … }` or
  `.tl-root button { … }`, stop working. A rule with up to two classes of specificity (0,2,0) no
  longer reaches those elements; at exactly 0,2,0 it depends on which stylesheet loads last. Start such a
  rule with `:root .tl-root` instead, as in `:root .tl-root h2 { font-size: 1.25rem }`, or use
  `!important`. Rules on `.tl-root` itself and `--tl-*` variables work as before.

  The table widget's header row, body and spacer rows now carry a class of their own, so a page's
  `tr` or `tbody` rules no longer reach them either.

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

- fc488ed: The built-in input follows a text field's format: `z.email()` gets `type="email"`, `z.url()`
  `type="url"` and `z.iso.date()` `type="date"`, with the browser's date picker. Email and URL
  boxes run left to right in a right-to-left page. Other formats stay plain text boxes, and
  browser validation bubbles still never show. A bad email or URL now matches `:invalid`, so a
  global `input:invalid` rule in your stylesheet can style it.
- Updated dependencies [c4d484d]
  - @tileloom/core@0.11.0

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
- 36c2355: A Next.js server component can now import `<Dashboard>` from `@tileloom/react` when the app
  builds with webpack (`next build --webpack`). The package used to re-export `@tileloom/core`
  with `export *`, which webpack rejects in a client module with "unsupported to use "export \*"
  in a client boundary". It now names each re-export. Nothing you import changes.
- Updated dependencies [1ed28c4]
- Updated dependencies [c894bf3]
- Updated dependencies [fb4224b]
- Updated dependencies [b444397]
  - @tileloom/core@0.10.0

## 0.9.0

### Minor Changes

- 85622e1: `<Dashboard>` now renders on the server and hydrates without an error, a warning or a mismatch, on React 18 and 19. The HTML has the title, the filter bar and every tile frame in its place showing "Loading"; data sources, actions and widget components run in the browser only. There is no new prop and no width to pass: until the dashboard has measured itself, CSS places the tiles where the grid then puts them, so an app that renders only in the browser also loses its first frame laid out for 1280px.

  Also fixed: in a right-to-left page the grid's tiles were pushed off screen.

  What a host page might notice: `.tl-root` is now a size container (`container-type: inline-size`), so the dashboard needs a parent that gives it a width. The filter bar's one-column layout comes from a container query on the new `tl-filters` class, and its Reset button is no longer wrapped in a `<div>`. Moving a tile with the arrow keys uses code that downloads with the add-widget wizard when editing starts.

- e61d241: The builds now start with `'use client'`, so a React Server Component can import `<Dashboard>` and the widgets without a wrapper file. `@tileloom/core` stays without it and runs on the server. In a server file, import core's functions from `@tileloom/core`, not from `@tileloom/react`. A bundler that rejects `export *` in a client module (webpack in Next.js) still needs your own `'use client'` file around `<Dashboard>`.

### Patch Changes

- @tileloom/core@0.9.0

## 0.8.2

### Patch Changes

- Updated dependencies [1548d4e]
  - @tileloom/core@0.8.2

## 0.8.1

### Patch Changes

- Updated dependencies [68549f2]
  - @tileloom/core@0.8.1

## 0.8.0

### Minor Changes

- 8d8ce3d: Add the Edit filters dialog: in edit mode, authors can now add, change and remove a dashboard's variables without touching the JSON. It needs no new props. The edited `variables` reach you through `onChange` and `onSave` like any other edit.

  - Edit filters sits in the edit toolbar next to Add widget. Each filter has a label, a type (Text, Number, Dropdown or Date range), a name and an optional default. A dropdown's choices are typed one per line, as `north` or `north = North`.
  - Saving the dialog is one edit. The filter bar shows it at once and Undo takes it back. With no filters left, the `variables` key is removed.
  - A filter that widgets read keeps its name and type, so a rename in the dialog can't break their bindings. It can still be removed. The bindings then stay as they are and those tiles wait.
  - A variable the author didn't touch is saved as it was. Keys tileloom doesn't know are kept, and choices written in code that the text box can't express are shown read-only.
  - The dialog's code is downloaded when Edit filters is first pressed. If that fails, the toolbar says so and the next press tries again.
  - `Labels` has two new keys, `editFilters` and `editFiltersFailed`, and an optional `filterEditor` group for the dialog's own strings, typed by the new `FilterEditorLabels` export. Their English defaults load with the dialog, so they are not in `defaultLabels`.
  - Reordering filters isn't in the dialog yet. Their order is the order of `variables` in the JSON.

### Patch Changes

- @tileloom/core@0.8.0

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

### Patch Changes

- Updated dependencies [0191adc]
  - @tileloom/core@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [822e48d]
  - @tileloom/core@0.6.0

## 0.5.0

### Minor Changes

- 94e6ef4: Bind a widget's params to dashboard variables in the wizard. On the data step, the "Where … comes from" picker now lists the dashboard's variables after the context keys, as "The Region filter", or "The Period filter's start date" and "end date" for a date range. A text param takes text and select variables and either end of a date range, a number param takes number variables, and a select param takes select variables whose options it all accepts. Picking one saves `{ "$var": "region" }`.

  A param that was bound to a variable in code used to be left out of the wizard. It now appears with its variable picked. Left alone, it is saved as it was, with its `default`. A binding to a variable the dashboard no longer has, or one that no longer fits the param, is shown as not available and kept until the author picks something else.

  `@tileloom/core/forms` adds `bindableVariables(param, variables)`, the matching rule behind the picker, and the `BindableVariable` type.

  Things to check when upgrading:

  - `Labels` has seven new keys (`variableValue`, `variableDateFrom`, `variableDateTo`, `variableUnavailable`, `boundToVariable`, `boundToVariableWaits`, `boundToUnavailableVariable`). The `labels` prop is partial, so nothing breaks, but a translated app shows the English defaults until it adds them. An object typed as the full `Labels` needs the new keys to compile.
  - Variables are still declared in the dashboard JSON. A dialog for adding and editing them is planned.
  - The wizard can't set a binding's own `default` yet. A param bound in the wizard to a number, select or date range variable without a declared default makes its tile wait until a viewer sets the filter, and the wizard says so.

### Patch Changes

- Updated dependencies [94e6ef4]
  - @tileloom/core@0.5.0

## 0.4.0

### Minor Changes

- b2732fc: A filter bar that sets dashboard variables. A dashboard that declares `variables` now shows one control per variable above its grid: a text or number input, a select, or two date inputs for a date range. Typed changes apply 400 ms after the last keystroke, on Enter or on blur, and a select applies at once. The tiles bound to the changed variable refetch, and "Reset filters" puts every variable back to its declared default. A dashboard without variables looks the same as before.

  `<Dashboard>` has two new optional props for keeping filters in a URL or in storage. `initialVariables` gives starting values by variable name. It is read once on mount, and a name the dashboard doesn't declare or a value that doesn't fit its variable is ignored. `onVariablesChange` is called when a viewer changes a filter, with every variable that has a value; passing that object back as `initialVariables` gives the same filters again. Filter values are never written into the saved dashboard.

  Core adds `isVariableValue(variable, value)`, which says whether a value is one the variable can hold.

  Things to check when upgrading:

  - `Labels` has eleven new keys for the bar (`filters`, `resetFilters`, `filtersReset`, `filterApplied`, `filterInvalid`, `filterChoose`, `filterDateFrom`, `filterDateTo`, `filterDateSeparator`, `filterDateOrder`, `filterDateIncomplete`). The `labels` prop is partial, so nothing breaks, but a translated app shows the English defaults until it adds them. An object typed as the full `Labels` needs the new keys to compile.
  - A tile whose query params change, through a filter or through `context`, now keeps showing its previous data with the refresh button spinning until the new data arrives. Before, it went back to "Loading".
  - A variable with a `default` can't be emptied in the bar. Declare it without a default if viewers should be able to clear it.

### Patch Changes

- Updated dependencies [b2732fc]
  - @tileloom/core@0.4.0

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

### Patch Changes

- Updated dependencies [dc63a75]
  - @tileloom/core@0.3.0

## 0.2.0

### Minor Changes

- eaed3cd: Set the dashboard's title and refresh interval from edit mode. The edit toolbar has a Dashboard settings button that opens a dialog with the title and an auto-refresh picker, from Off to every hour. Saving the dialog is one undo step and reaches `onChange` and `onSave` like any other edit, so there are no new props. The dashboard JSON gains an optional top-level `refreshInterval`, in seconds and at least 5, which is the default for widgets that don't set their own; a widget's own interval still wins. Core adds `updateDashboardSettings` and the `DashboardSettings` type. New labels: `dashboardSettings`, `dashboardTitle`, `autoRefresh`, `autoRefreshHelp`, `autoRefreshOff`, `autoRefreshEvery` and `dashboardSettingsUpdated`.

  If your app already stores its own top-level `refreshInterval` on a dashboard, it is now validated: a value that isn't a number of 5 or more fails to load.

### Patch Changes

- Updated dependencies [eaed3cd]
  - @tileloom/core@0.2.0

## 0.1.1

### Patch Changes

- @tileloom/core@0.1.1

## 0.1.0

### Minor Changes

- 8504bce: Add the add-widget wizard. In edit mode, Add widget opens a dialog that walks through the widget type, a data source for each input slot (with its params) and the widget's title and options. The forms are generated from `paramsSchema` and `optionsSchema`. The new widget goes into the first free spot, and focus moves to its move handle so it can be placed with the arrow keys. New labels cover the wizard's text.
- 321a101: Add edit mode. Press Edit to drag tiles by their handle, resize them from the corner and remove them, then Save (calls `onSave`) or Cancel. `mode`, `defaultMode`, `onModeChange`, `canEdit` and `onChange` control it. Core adds `updateLayout` and `removeWidget`.
- 39e8ad6: Change a widget after adding it. In edit mode each tile has an edit button that reopens the wizard filled in from the widget: its type, data sources, params (fixed values and bindings), title and options. Saving replaces the widget in place, keeping its id and position, and undo reverts it. Settings the wizard has no input for are kept while the type stays the same. Core adds `replaceWidget`. New labels: `editWidget`, `editWidgetTitle` and `widgetUpdated`.
- b86be8d: First release. Register your data sources and widget types, render a `<Dashboard>`, and let people edit it: move and resize tiles with the mouse or keyboard, add widgets through the wizard, bind parameters to values from your page, and save the dashboard JSON wherever you like. `@tileloom/widgets` adds a KPI card, line and bar charts, a table and a list.
- ef30f48: Dashboards now take on the host page's colors, font and light or dark mode instead of a built-in theme. Set `--tl-*` variables on the dashboard or any ancestor to adjust it, or import `@tileloom/react/themes/shadcn.css` (or `shadcn-v3.css`) to reuse an app's shadcn tokens.
- 3f21deb: Move and resize tiles from the keyboard in edit mode. Focus a tile's move handle, then use the arrow keys to move it one cell or Shift and the arrow keys to resize it. Screen readers hear each change. New labels: `keyboardHint`, `widgetMoved` and `widgetResized`.
- e4898c0: Add `<Dashboard>` in view mode. It renders saved dashboard JSON on a responsive grid, runs each widget's queries through TanStack Query (`useWidgetData`), shows loading, waiting-for-context and error states, and keeps widgets of unknown types as placeholders. Widget types are written with `defineWidgetType`, and every string can be changed through `labels`.
- 25de84b: Tiles get a refresh button, an empty state, and error messages with a Try again button. Invalid widget options get their own message. Core adds `isEmptyResult`.
- ffb2f54: Add undo and redo to edit mode, with toolbar buttons and the usual shortcuts: Ctrl+Z (⌘Z) to undo, Ctrl+Shift+Z or Ctrl+Y to redo. The history covers every change since editing started, and `onChange` receives the dashboard after each undo or redo. New labels: `undo`, `redo`, `changeUndone` and `changeRedone`.
- c757a50: Add the KPI card (`@tileloom/widgets/kpi`): a value, its change from `previous`, and progress toward an optional target, with number, percent and currency formatting through `Intl`. `createKpiWidget` takes your own labels and locale. `@tileloom/react` now exports the saved dashboard type as `DashboardJson`, and its stylesheet covers the built-in widgets.
- 2c06232: Add the line chart (`@tileloom/widgets/line`), drawn with ECharts' SVG renderer and imported from its own entry point so other apps never load ECharts. It takes series results on a date, number or category axis, with up to three dashed comparison lines, and gives screen readers a table of the values. Charts take their colors from the new `--tl-chart-1` to `--tl-chart-5` tokens, which the shadcn presets map to shadcn's chart colors. Widgets now get the same parsed options object until the options change, so their memos hold across renders.
- e97fd63: Bind widget params to context from the add-widget wizard. Pass `contextSchema` to `<Dashboard>` and the wizard lets each param take a matching context key instead of a fixed value, saving it as `{ "$ctx": key }`. Core adds `bindableKeys` to `@tileloom/core/forms`. New labels: `valueSource`, `fixedValue`, `contextValue` and `boundToContext`.

### Patch Changes

- f5e09d4: Remove the unused `@tanstack/react-pacer` dependency.
- 69629e1: Load the add-widget wizard and TanStack Form only when edit mode starts. View-only dashboards no longer download them. This applies to the ESM build; the CommonJS build is still one file.
- Updated dependencies [57a924c]
- Updated dependencies [6131241]
- Updated dependencies [f521acd]
- Updated dependencies [b5ddde3]
- Updated dependencies [c0a1f78]
- Updated dependencies [d8a8417]
- Updated dependencies [321a101]
- Updated dependencies [39e8ad6]
- Updated dependencies [b86be8d]
- Updated dependencies [25de84b]
- Updated dependencies [e97fd63]
  - @tileloom/core@0.1.0
