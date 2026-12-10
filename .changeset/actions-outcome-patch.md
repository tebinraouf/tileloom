---
'@tileloom/core': patch
---

Three fixes to `@tileloom/core/actions`. `ActionOutcome` now lists `invalid` and `rejected` as
separate members, so an if/else chain over `outcome.status` narrows to `never` at the end; the two
keep the same fields and existing code compiles unchanged. `runAction` called without options, or
without an action, resolves to `error` with a `TypeError` instead of rejecting. A `success`
outcome carries its own copy of `invalidates`, so changing that list no longer changes what later
runs of the action refetch.
