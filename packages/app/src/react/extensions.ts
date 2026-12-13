import type { AnyAction, AnyDataSource, DashboardJson, ReactWidgetType } from '@tileloom/react';
import type { ComponentType } from 'react';
import type { HostContext } from '../entity';

/** What a block or page component receives besides its own props. */
export interface BlockContext {
  /** The route's parameters, such as `id`. */
  params: Readonly<Record<string, string>>;
  /** Shared state values, by name. */
  state: Readonly<Record<string, unknown>>;
  setState(name: string, value: unknown): void;
}

// `any`: each block has its own props, checked against the catalog's schema (decision 178).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AppBlocks = Readonly<Record<string, ComponentType<any>>>;

/** Dashboard pages: their widgets, data and storage (decisions 112, 172). */
export interface AppDashboards {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  widgetTypes: readonly ReactWidgetType<any>[];
  dataSources: readonly AnyDataSource[];
  actions?: readonly AnyAction[];
  load(name: string, context: HostContext): Promise<DashboardJson>;
  /** Without it, dashboard pages can't be edited. */
  save?(name: string, dashboard: DashboardJson, context: HostContext): Promise<void>;
}
