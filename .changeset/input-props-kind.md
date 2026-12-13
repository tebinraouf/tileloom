---
'@tileloom/react': minor
---

Input components get `kind`, the field's type, so a component written for several types can
`switch (props.kind)` to narrow `value` and `onChange` without a cast.
