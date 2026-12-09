---
'@tileloom/react': minor
---

Add undo and redo to edit mode, with toolbar buttons and the usual shortcuts: Ctrl+Z (⌘Z) to undo, Ctrl+Shift+Z or Ctrl+Y to redo. The history covers every change since editing started, and `onChange` receives the dashboard after each undo or redo. New labels: `undo`, `redo`, `changeUndone` and `changeRedone`.
