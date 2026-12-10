export * from '@tileloom/core';
// Actions have their own entry point in core (decision 65). Apps still install one package.
export * from '@tileloom/core/actions';
// The component below takes the name `Dashboard`, so the saved-JSON type is offered as this.
export type { Dashboard as DashboardJson } from '@tileloom/core';
export { Dashboard, type DashboardMode, type DashboardProps } from './Dashboard';
export { formWidget, type FormOptions } from './form-widget';
export { defaultLabels, type FilterEditorLabels, type Labels } from './labels';
export {
  useWidgetData,
  UnknownDataSourceError,
  type QueryFailure,
  type WidgetData,
  type WidgetDataState,
} from './use-widget-data';
export { defineWidgetType, type ReactWidgetType, type WidgetProps } from './widget-type';
