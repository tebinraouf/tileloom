---
'@tileloom/core': minor
'@tileloom/react': minor
---

Use your own input components in generated forms. `<Dashboard inputComponents>` takes a map
from a field type (`text`, `number`, `boolean`, `select`) or a format named in the schema to a
component, and the form tile and the add-widget wizard draw their fields with it. tileloom
still renders each label, help text and error, and checks every value as before. The types
`InputComponents`, `InputProps`, `InputValues` and `FormField` are exported from
`@tileloom/react`. In `@tileloom/core/forms`, `describeFields` now reports a field's `format`,
read from `.meta({ format })` or from a string schema such as `z.email()` or `z.iso.date()`.
In a form tile, Enter no longer submits when the key press was already handled
(`defaultPrevented`), when its target is an expanded control, or when it comes from a popup
rendered outside the tile.
