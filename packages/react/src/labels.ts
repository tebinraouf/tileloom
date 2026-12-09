/** Every string tileloom shows. Pass a partial object to `<Dashboard labels>` to translate. */
export interface Labels {
  loading: string;
  refresh: string;
  retry: string;
  empty: string;
  waitingForContext: (missing: string[]) => string;
  queryFailed: string;
  invalidOptions: string;
  unknownWidgetType: (type: string) => string;
  unknownDataSource: (id: string) => string;
  invalidDashboard: string;
  emptyDashboard: string;
  edit: string;
  save: string;
  saving: string;
  cancel: string;
  saveFailed: string;
  unsavedChanges: string;
  moveWidget: (title: string) => string;
  removeWidget: (title: string) => string;
  /** Read by screen readers on each tile's move button. */
  keyboardHint: string;
  /** Announced after a keyboard move. Column and row count from 1. */
  widgetMoved: (title: string, column: number, row: number) => string;
  /** Announced after a keyboard resize, in grid cells. */
  widgetResized: (title: string, width: number, height: number) => string;
}

export const defaultLabels: Labels = {
  loading: 'Loading',
  refresh: 'Refresh',
  retry: 'Try again',
  empty: 'No data',
  waitingForContext: (missing) => `Waiting for ${missing.join(', ')}`,
  queryFailed: "Couldn't load this widget.",
  invalidOptions: "This widget's settings aren't valid. Edit the widget to fix them.",
  unknownWidgetType: (type) =>
    `This widget's type "${type}" isn't available. It's kept as is when you save.`,
  unknownDataSource: (id) => `The data source "${id}" isn't registered.`,
  invalidDashboard: "This dashboard couldn't be loaded.",
  emptyDashboard: 'This dashboard has no widgets yet.',
  edit: 'Edit',
  save: 'Save',
  saving: 'Saving…',
  cancel: 'Cancel',
  saveFailed: "Couldn't save. Your changes are still here, so you can try again.",
  unsavedChanges: 'Unsaved changes',
  moveWidget: (title) => `Move ${title}`,
  removeWidget: (title) => `Remove ${title}`,
  keyboardHint: 'Use the arrow keys to move. Hold Shift and use the arrow keys to resize.',
  widgetMoved: (title, column, row) => `Moved ${title} to column ${column}, row ${row}`,
  widgetResized: (title, width, height) => `Resized ${title} to ${width} by ${height}`,
};
