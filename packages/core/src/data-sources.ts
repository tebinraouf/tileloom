import type * as z4 from 'zod/v4/core';
import { createRegistry, type Registry } from './registry';
import type { ResultByShape, ResultShape } from './results';

/** What tileloom passes to a data source's `query` besides the params. */
export interface QueryContext {
  /** Aborted when the widget unmounts, its params change, or a newer refresh starts. */
  signal: AbortSignal;
  /** The `context` prop of `<Dashboard>`, for data sources that need more than their params. */
  context: Readonly<Record<string, unknown>>;
}

/**
 * A data source the host app registers. tileloom never fetches anything itself: it calls
 * `query` with params that have been resolved and validated against `paramsSchema`.
 *
 * `paramsSchema` can be a Zod or Zod Mini object schema. The wizard generates the params form
 * from it, so give fields a `.describe()` or `.meta({ title })` for readable labels.
 */
export interface DataSourceDefinition<
  S extends ResultShape = ResultShape,
  P extends z4.$ZodType = z4.$ZodType,
> {
  id: string;
  name: string;
  description?: string;
  returns: S;
  paramsSchema?: P;
  query(params: z4.output<P>, context: QueryContext): Promise<ResultByShape[S]>;
}

/** Any data source, whatever its shape or params. */
// `any` keeps sources with different param types assignable to one list.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDataSource = DataSourceDefinition<ResultShape, any>;

/**
 * Identity helper that infers `query`'s param and return types from `returns` and
 * `paramsSchema`, so a mismatch is a type error where the source is written.
 */
export function defineDataSource<
  const S extends ResultShape,
  P extends z4.$ZodType = z4.$ZodType<Record<string, never>>,
>(definition: DataSourceDefinition<S, P>): DataSourceDefinition<S, P> {
  return definition;
}

export type DataSourceRegistry = Registry<AnyDataSource>;

export function createDataSourceRegistry(sources: readonly AnyDataSource[]): DataSourceRegistry {
  return createRegistry(sources, (source) => source.id, 'data source');
}

/** The data sources whose result shape is one of `shapes`, in registration order. */
export function dataSourcesForShapes(
  registry: DataSourceRegistry,
  shapes: readonly ResultShape[],
): AnyDataSource[] {
  return registry.list().filter((source) => shapes.includes(source.returns));
}
