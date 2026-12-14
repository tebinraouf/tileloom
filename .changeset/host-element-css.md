---
'@tileloom/react': patch
'@tileloom/widgets': patch
---

Your page's element CSS no longer resizes or restyles the dashboard's own headings, buttons,
inputs and tables. A page rule like the Vite starter's `h2 { font-size: 24px }` or
`button:hover { border-color: … }` used to change the dashboard title, the toolbar and the
wizard, because tileloom's styles are in cascade layers and an unlayered rule beats them. Your
widgets and input components keep your styles.

Existing `.tl-root …` rules that restyle tileloom's own elements, like `.tl-root h2 { … }` or
`.tl-root button { … }`, stop working. A rule with up to two classes of specificity (0,2,0) no
longer reaches those elements; at exactly 0,2,0 it depends on which stylesheet loads last. Start such a
rule with `:root .tl-root` instead, as in `:root .tl-root h2 { font-size: 1.25rem }`, or use
`!important`. Rules on `.tl-root` itself and `--tl-*` variables work as before.

The table widget's header row, body and spacer rows now carry a class of their own, so a page's
`tr` or `tbody` rules no longer reach them either.
