---
'@tileloom/react': minor
---

In Edit filters, the Type and Default dropdowns now use your `select` input component and the default dates your `date` component. No code change is needed. Like a dropdown filter, the component gets the texts people see as `field.choices`, and tileloom maps the one picked back to its value. A Default dropdown keeps the built-in one while two choices show the same text or one shows none. The Choices box and the dashboard settings' Auto-refresh dropdown stay built-in. If your select renders buttons, give them `type="button"`, since Edit filters is a form.
