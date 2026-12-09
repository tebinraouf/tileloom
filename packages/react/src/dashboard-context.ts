import { createContext, useContext } from 'react';
import type * as z4 from 'zod/v4/core';
import type { DataSourceRegistry, WidgetTypeRegistry } from '@tileloom/core';
import type { Labels } from './labels';
import type { ReactWidgetType } from './widget-type';

export interface DashboardContextValue {
  widgetTypes: WidgetTypeRegistry<ReactWidgetType>;
  dataSources: DataSourceRegistry;
  context: Readonly<Record<string, unknown>>;
  /** Declares the context keys the wizard offers for binding. */
  contextSchema?: z4.$ZodType;
  labels: Labels;
}

export const DashboardContext = createContext<DashboardContextValue | null>(null);

export function useDashboardContext(): DashboardContextValue {
  const value = useContext(DashboardContext);
  if (!value) throw new Error('This component must be rendered inside <Dashboard>.');
  return value;
}
