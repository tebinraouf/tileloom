---
'@tileloom/react': patch
'@tileloom/widgets': patch
---

Your page's element CSS no longer resizes or restyles the dashboard's own headings, buttons,
inputs and tables. A page rule like the Vite starter's `h2 { font-size: 24px }` or
`button:hover { border-color: … }` used to change the dashboard title, the toolbar and the
wizard, because tileloom's styles are in cascade layers and an unlayered rule beats them. Your
widgets and input components keep your styles. To change one of tileloom's elements on purpose,
use `!important` or a selector that starts with `:root .tl-root`, such as
`:root .tl-root h2 { font-size: 1.25rem }`. The table widget's header row, body and spacer rows
now carry a class of their own, so a page's `tr` or `tbody` rules no longer reach them either.
