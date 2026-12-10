import * as z4 from 'zod/v4/core';
import { resolveParams, type Params } from './bindings';
import type { AnyDataSource } from './data-sources';
import { validateResult, type ShapedResult } from './results';

/** A bound param's context key is missing and has no default. */
export class MissingContextError extends Error {
  constructor(readonly missing: string[]) {
    super(`Waiting for context: ${missing.join(', ')}.`);
    this.name = 'MissingContextError';
  }
}

/** A bound param's variable has no value and the binding has no default. */
export class MissingVariableError extends Error {
  constructor(readonly missing: string[]) {
    super(`Waiting for variables: ${missing.join(', ')}.`);
    this.name = 'MissingVariableError';
  }
}

/** The resolved params don't match the data source's `paramsSchema`. */
export class InvalidParamsError extends Error {
  constructor(
    readonly dataSourceId: string,
    readonly issues: string[],
  ) {
    super(`Invalid params for data source "${dataSourceId}": ${issues.join('; ')}`);
    this.name = 'InvalidParamsError';
  }
}

/** The data source returned something other than its declared shape. */
export class InvalidResultError extends Error {
  constructor(
    readonly dataSourceId: string,
    readonly issues: string[],
  ) {
    super(`Data source "${dataSourceId}" returned an invalid result: ${issues.join('; ')}`);
    this.name = 'InvalidResultError';
  }
}

export interface ExecuteQueryOptions {
  source: AnyDataSource;
  params?: Params;
  context?: Readonly<Record<string, unknown>>;
  /** Variable values by name, for `$var` params. Start from `variableDefaults`. */
  variables?: Readonly<Record<string, unknown>>;
  signal?: AbortSignal;
  /**
   * Check the result against the declared shape. This walks every row, so the React layer
   * turns it on in development builds only.
   */
  validate?: boolean;
}

function formatIssues(issues: readonly z4.$ZodIssue[]): string[] {
  return issues.map((issue) =>
    issue.path.length > 0 ? `${issue.path.map(String).join('.')}: ${issue.message}` : issue.message,
  );
}

/**
 * Runs one query: resolves context and variable bindings, validates the params (applying the schema's
 * defaults), calls the data source and tags the result with its shape. Throws
 * MissingContextError, MissingVariableError, InvalidParamsError or InvalidResultError for
 * problems tileloom can name; errors from the data source itself pass through unchanged.
 */
export async function executeQuery(options: ExecuteQueryOptions): Promise<ShapedResult> {
  const { source, params = {}, context = {}, validate = false } = options;
  const signal = options.signal ?? new AbortController().signal;

  const resolved = resolveParams(params, context, options.variables);
  if (!resolved.ok) {
    throw resolved.missing.length > 0
      ? new MissingContextError(resolved.missing)
      : new MissingVariableError(resolved.missingVariables);
  }

  let queryParams: unknown = resolved.params;
  if (source.paramsSchema) {
    const parsed = await z4.safeParseAsync(source.paramsSchema, resolved.params);
    if (!parsed.success) throw new InvalidParamsError(source.id, formatIssues(parsed.error.issues));
    queryParams = parsed.data;
  }

  signal.throwIfAborted();
  const data: unknown = await source.query(queryParams, { signal, context });

  if (validate) {
    const checked = validateResult(source.returns, data);
    if (!checked.ok) throw new InvalidResultError(source.id, checked.issues);
  }
  return { shape: source.returns, data } as ShapedResult;
}
