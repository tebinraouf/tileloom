import { createContext, lazy, useContext } from 'react';
import type * as z4 from 'zod/v4/core';
import type { DashboardVariable, DataSourceRegistry, WidgetTypeRegistry } from '@tileloom/core';
import type { ActionRegistry } from '@tileloom/core/actions';
import type { InputComponents } from './input-components';
import type { Labels } from './labels';
import type { FieldInput } from './wizard/FieldInput';
import type { ReactWidgetType } from './widget-type';

export interface DashboardContextValue {
  widgetTypes: WidgetTypeRegistry<ReactWidgetType>;
  dataSources: DataSourceRegistry;
  /** The actions form tiles can run. */
  actions: ActionRegistry;
  context: Readonly<Record<string, unknown>>;
  /** The dashboard's variables, for their labels. */
  variableDefinitions?: readonly DashboardVariable[];
  /** Variable values by name, for `$var` params. */
  variables: Readonly<Record<string, unknown>>;
  /** Declares the context keys the wizard offers for binding. */
  contextSchema?: z4.$ZodType;
  /** The host's input components for generated forms, by field type or format. */
  inputComponents?: InputComponents;
  /**
   * The wizard's field, which draws a host's input where `inputComponents` has one, once the
   * wizard's code has arrived. Edit filters, in a chunk of its own, uses it (decision 191).
   */
  Field?: typeof FieldInput;
  labels: Labels;
  /** The dashboard's refresh interval in seconds, for widgets that don't set their own. */
  refreshInterval?: number;
  /** True in edit mode, where actions never run. */
  editing: boolean;
  /**
   * False until the dashboard has measured its width. Until then nothing is fetched, and a widget
   * renders only when the query cache already has all of its data.
   */
  live: boolean;
  /** Speaks a message through the dashboard's live region. The same one twice is spoken twice. */
  announce: (message: string) => void;
}

/**
 * The form tile's component, which loads when a dashboard shows one. It lives here, in a module
 * the wizard imports anyway, so the wizard can recognize the form tile without importing
 * `form-widget.tsx`. Then that file stays in `index.js` instead of a chunk of its own in the
 * initial load (decision 199).
 */
export const FormTile = lazy(() => import('./form/FormTile'));

export const DashboardContext = createContext<DashboardContextValue | null>(null);

export function useDashboardContext(): DashboardContextValue {
  const value = useContext(DashboardContext);
  if (!value) throw new Error('This component must be rendered inside <Dashboard>.');
  return value;
}
