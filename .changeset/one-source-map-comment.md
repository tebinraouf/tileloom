---
'@tileloom/core': patch
'@tileloom/react': patch
'@tileloom/widgets': patch
---

The built files end with one `//# sourceMappingURL` comment. They used to end with two identical
ones, because the build's tree-shaking step and tsup each wrote one. The source maps are
unchanged, and nothing you import changes.
