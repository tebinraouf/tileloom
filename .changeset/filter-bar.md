---
'@tileloom/core': minor
'@tileloom/react': minor
---

A filter bar that sets dashboard variables. A dashboard that declares `variables` now shows one control per variable above its grid: a text or number input, a select, or two date inputs for a date range. Typed changes apply 400 ms after the last keystroke, on Enter or on blur, and a select applies at once. The tiles bound to the changed variable refetch, and "Reset filters" puts every variable back to its declared default. A dashboard without variables looks the same as before.

`<Dashboard>` has two new optional props for keeping filters in a URL or in storage. `initialVariables` gives starting values by variable name. It is read once on mount, and a name the dashboard doesn't declare or a value that doesn't fit its variable is ignored. `onVariablesChange` is called when a viewer changes a filter, with every variable that has a value; passing that object back as `initialVariables` gives the same filters again. Filter values are never written into the saved dashboard.

Core adds `isVariableValue(variable, value)`, which says whether a value is one the variable can hold.

Things to check when upgrading:

- `Labels` has eleven new keys for the bar (`filters`, `resetFilters`, `filtersReset`, `filterApplied`, `filterInvalid`, `filterChoose`, `filterDateFrom`, `filterDateTo`, `filterDateSeparator`, `filterDateOrder`, `filterDateIncomplete`). The `labels` prop is partial, so nothing breaks, but a translated app shows the English defaults until it adds them. An object typed as the full `Labels` needs the new keys to compile.
- A tile whose query params change, through a filter or through `context`, now keeps showing its previous data with the refresh button spinning until the new data arrives. Before, it went back to "Loading".
- A variable with a `default` can't be emptied in the bar. Declare it without a default if viewers should be able to clear it.
