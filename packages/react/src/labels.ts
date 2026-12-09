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
};
