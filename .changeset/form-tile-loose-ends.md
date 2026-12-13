---
'@tileloom/react': patch
---

Form tile fixes. A field message now goes as soon as the value is fixed, so the first click on
the submit button lands. An `ActionError` with no message shows the generic `actionFailed`
message, without Try again. A repeated message is shown and announced once. A run that ends
while the dashboard is being edited clears "Working…" from the live region and, after a
success, resets the form. The wizard shows a saved `$ctx` binding to a key it doesn't offer as
"The page's shop.id" and keeps it, so `labels.contextValue` may now get a raw key.
