---
'@tileloom/core': minor
'@tileloom/react': minor
---

Bind a widget's params to dashboard variables in the wizard. On the data step, the "Where … comes from" picker now lists the dashboard's variables after the context keys, as "The Region filter", or "The Period filter's start date" and "end date" for a date range. A text param takes text and select variables and either end of a date range, a number param takes number variables, and a select param takes select variables whose options it all accepts. Picking one saves `{ "$var": "region" }`.

A param that was bound to a variable in code used to be left out of the wizard. It now appears with its variable picked. Left alone, it is saved as it was, with its `default`. A binding to a variable the dashboard no longer has, or one that no longer fits the param, is shown as not available and kept until the author picks something else.

`@tileloom/core/forms` adds `bindableVariables(param, variables)`, the matching rule behind the picker, and the `BindableVariable` type.

Things to check when upgrading:

- `Labels` has seven new keys (`variableValue`, `variableDateFrom`, `variableDateTo`, `variableUnavailable`, `boundToVariable`, `boundToVariableWaits`, `boundToUnavailableVariable`). The `labels` prop is partial, so nothing breaks, but a translated app shows the English defaults until it adds them. An object typed as the full `Labels` needs the new keys to compile.
- Variables are still declared in the dashboard JSON. A dialog for adding and editing them is planned.
- The wizard can't set a binding's own `default` yet. A param bound in the wizard to a number, select or date range variable without a declared default makes its tile wait until a viewer sets the filter, and the wizard says so.
