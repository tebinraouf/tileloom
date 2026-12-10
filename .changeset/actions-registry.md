---
'@tileloom/core': minor
---

Add an actions registry, at the new entry point `@tileloom/core/actions`. An action is the write counterpart of a data source: a host registers `{ id, name, inputSchema, run }`, and tileloom calls `run` only with input that passed the schema.

- `defineAction(definition)` infers `run`'s input type from `inputSchema`. A definition can also list the data source ids it changes (`invalidates`) and ask for confirmation first (`confirm: true`, or a string with the question).
- `createActionRegistry(actions)` returns the same registry shape data sources use. An empty or duplicate id, a missing `run` or a malformed `invalidates` throws when the registry is built.
- `runAction({ action, input, context, signal })` validates the input, calls `run` and never rejects. It resolves to `success` (with `data` and `invalidates`), `invalid` (the schema refused the input and `run` was not called), `rejected` (`run` threw an `ActionError`), `error` (anything else was thrown) or `aborted`. `invalid` and `rejected` both carry `formErrors` and `fieldErrors`, keyed by dot path.
- `ActionError(message, fieldErrors)` is what `run` throws to refuse an input with messages for the viewer.

This is the core half only. No widget runs an action yet, dashboard JSON is unchanged, and `@tileloom/core` and `@tileloom/react` don't re-export the new entry point. The form tile that uses it comes in a later release.
