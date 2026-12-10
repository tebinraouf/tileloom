---
'@tileloom/core': minor
'@tileloom/react': minor
---

Dashboard variables in core. A dashboard can declare `variables` (text, number, select or date range), and a param reads one with `{ "$var": "region" }`, built with `bindVariable('region')`. For a date range, `period.from` and `period.to` give one end. Variables are resolved apart from `context`: `$var` never reads context and `$ctx` never reads a variable. In this release a variable always has its declared default; the filter bar that lets viewers change it comes next. A tile bound to a variable with no value waits and names the variable by its label.

The dashboard format is now version 2. `loadDashboard` and `<Dashboard>` upgrade version 1 dashboards on load, changing nothing but the version number, and everything saved from now on is version 2. An older tileloom refuses a version 2 dashboard and asks for an upgrade, so upgrade every app that reads your stored dashboards before one of them starts saving.

Core adds `bindVariable`, `isVariableBinding`, `variableBindingSchema`, `variableDefaults`, `MissingVariableError`, a `variables` option on `executeQuery`, an optional third argument to `resolveParams`, and the types `VariableBinding`, `DashboardVariable`, `VariableValue` and `DateRange`. When `resolveParams` fails, its result now has `missingVariables` next to `missing`. `Dashboard.version` is typed `1 | 2`, so code that writes `version: 1` still compiles. In the wizard, a param bound to a variable is left out of the form and saved back unchanged.

Things to check when upgrading:

- A version 1 param that was exactly `{ "$var": "name" }`, with or without `default`, used to be sent to the data source as that object. It is now a variable binding: the dashboard loads with an "Unknown variable" warning and that tile waits, or uses the binding's `default`.
- If your app stored its own top-level `variables` field on a dashboard, it is now validated as variable declarations, and a value that doesn't fit fails to load.
- `validateDashboard` checks the current version only. Called directly on a version 1 dashboard it now returns an error that says to use `loadDashboard`, which upgrades first.
- A test that compares a failed `resolveParams` result with `toEqual({ ok: false, missing })` needs the new `missingVariables: []`.
