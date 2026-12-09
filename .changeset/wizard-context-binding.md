---
'@tileloom/core': minor
'@tileloom/react': minor
---

Bind widget params to context from the add-widget wizard. Pass `contextSchema` to `<Dashboard>` and the wizard lets each param take a matching context key instead of a fixed value, saving it as `{ "$ctx": key }`. Core adds `bindableKeys` to `@tileloom/core/forms`. New labels: `valueSource`, `fixedValue`, `contextValue` and `boundToContext`.
