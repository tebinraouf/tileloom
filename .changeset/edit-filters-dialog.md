---
'@tileloom/react': minor
---

Add the Edit filters dialog: in edit mode, authors can now add, change and remove a dashboard's variables without touching the JSON. It needs no new props. The edited `variables` reach you through `onChange` and `onSave` like any other edit.

- Edit filters sits in the edit toolbar next to Add widget. Each filter has a label, a type (Text, Number, Dropdown or Date range), a name and an optional default. A dropdown's choices are typed one per line, as `north` or `north = North`.
- Saving the dialog is one edit. The filter bar shows it at once and Undo takes it back. With no filters left, the `variables` key is removed.
- A filter that widgets read keeps its name and type, so a rename in the dialog can't break their bindings. It can still be removed. The bindings then stay as they are and those tiles wait.
- A variable the author didn't touch is saved as it was. Keys tileloom doesn't know are kept, and choices written in code that the text box can't express are shown read-only.
- The dialog's code is downloaded when Edit filters is first pressed. If that fails, the toolbar says so and the next press tries again.
- `Labels` has two new keys, `editFilters` and `editFiltersFailed`, and an optional `filterEditor` group for the dialog's own strings, typed by the new `FilterEditorLabels` export. Their English defaults load with the dialog, so they are not in `defaultLabels`.
- Reordering filters isn't in the dialog yet. Their order is the order of `variables` in the JSON.
