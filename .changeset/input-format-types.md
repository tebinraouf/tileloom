---
'@tileloom/react': patch
---

The built-in input follows a text field's format: `z.email()` gets `type="email"`, `z.url()`
`type="url"` and `z.iso.date()` `type="date"`, with the browser's date picker. Email and URL
boxes run left to right in a right-to-left page. Other formats stay plain text boxes, and
browser validation bubbles still never show. A bad email or URL now matches `:invalid`, so a
global `input:invalid` rule in your stylesheet can style it.
