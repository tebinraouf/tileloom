---
'@tileloom/core': minor
'@tileloom/react': minor
---

Set the dashboard's title and refresh interval from edit mode. The edit toolbar has a Dashboard settings button that opens a dialog with the title and an auto-refresh picker, from Off to every hour. Saving the dialog is one undo step and reaches `onChange` and `onSave` like any other edit, so there are no new props. The dashboard JSON gains an optional top-level `refreshInterval`, in seconds and at least 5, which is the default for widgets that don't set their own; a widget's own interval still wins. Core adds `updateDashboardSettings` and the `DashboardSettings` type. New labels: `dashboardSettings`, `dashboardTitle`, `autoRefresh`, `autoRefreshHelp`, `autoRefreshOff`, `autoRefreshEvery` and `dashboardSettingsUpdated`.

If your app already stores its own top-level `refreshInterval` on a dashboard, it is now validated: a value that isn't a number of 5 or more fails to load.
