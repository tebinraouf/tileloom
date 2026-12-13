import type { AnyAction, AnyDataSource, DashboardJson, ReactWidgetType } from '@tileloom/react';
import type { ComponentType } from 'react';
import type { HostContext } from '../entity';
import type { DashboardStorage } from '../storage';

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
export type AppDashboards = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  widgetTypes: readonly ReactWidgetType<any>[];
  dataSources: readonly AnyDataSource[];
  actions?: readonly AnyAction[];
  /**
   * Dashboards the server already loaded, by page name, so the first paint has no loading state
   * (decision 119). Loaded the same way as `load` or `storage.load` would.
   */
  initial?: Readonly<Record<string, { dashboard: DashboardJson; revision?: string }>>;
} & (
  | {
      load(name: string, context: HostContext): Promise<DashboardJson>;
      /** Without it, dashboard pages can't be edited. */
      save?(name: string, dashboard: DashboardJson, context: HostContext): Promise<void>;
      storage?: never;
    }
  | {
      /**
       * Loads and saves by page name, with revisions: a stale save says the dashboard changed
       * elsewhere and keeps the edits. A name with nothing saved starts as an empty dashboard.
       */
      storage: DashboardStorage;
      load?: never;
      save?: never;
    }
);
