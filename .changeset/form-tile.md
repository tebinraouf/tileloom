---
'@tileloom/core': minor
'@tileloom/react': minor
---

Add the form tile: a widget that runs one of your actions from a dashboard. Pass the actions to `<Dashboard actions>` and add `formWidget` to `widgetTypes`.

- The form is generated from the action's `inputSchema`, with a text field, number field, checkbox or select per input. It checks the fields, asks first when the action has `confirm`, calls `run`, and afterwards refetches every tile that reads a data source in `invalidates`.
- An `ActionError` shows its message above the button and its field messages under the fields. Anything else that is thrown shows a generic message with Try again, and never the error's own text.
- An input can be bound in the tile's `options.inputs` to `{ "$ctx": key }` or `{ "$var": name }`. A bound input is shown read-only, and the viewer can't change what is sent for it. The wizard's second step picks the action and where each input comes from.
- Actions never run in edit mode. The tile shows a disabled preview there.
- `@tileloom/react` now re-exports `@tileloom/core/actions` (`defineAction`, `ActionError`, `runAction` and the types), and exports `formWidget` and `FormOptions`. `Labels` has 21 new keys for the form's text.
- In `@tileloom/core`, `createWidgetTypeRegistry` accepts a widget type with no input slots. It used to throw for one. A tile without queries has no refresh button.

Registering an action is not access control: `run` must still check permission on the server. Dashboard JSON needs no new version. The tile loads in its own chunk, only on dashboards that show one.
