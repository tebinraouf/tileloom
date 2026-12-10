import * as z from 'zod/mini';
import { nonEmpty } from './checks';

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/**
 * A param that takes its value from the `context` prop of `<Dashboard>` when the query runs.
 * `$ctx` is a key, or a dot path such as `customer.id`. `default` is used when the context
 * doesn't have the key.
 */
export interface ContextBinding {
  $ctx: string;
  default?: JsonValue;
}

/**
 * A param that takes its value from a dashboard variable when the query runs. `$var` is a
 * variable name, or `name.from` / `name.to` for one end of a date range. `default` is used when
 * the variable has no value.
 */
export interface VariableBinding {
  $var: string;
  default?: JsonValue;
}

/** A saved param: a literal JSON value, a context binding or a variable binding. */
export type ParamValue = JsonValue | ContextBinding | VariableBinding;

export type Params = Record<string, ParamValue>;

export const jsonValueSchema: z.ZodMiniType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

const fallback = z.optional(jsonValueSchema);

export const contextBindingSchema = z.strictObject({ $ctx: nonEmpty, default: fallback });

export const variableBindingSchema = z.strictObject({ $var: nonEmpty, default: fallback });

// A binding is tried first, so `{ "$ctx": ... }` or `{ "$var": ... }` is always read as one.
export const paramValueSchema = z.union([
  contextBindingSchema,
  variableBindingSchema,
  jsonValueSchema,
]);

export const paramsSchema = z.record(z.string(), paramValueSchema);

/** Builds a binding. `bind('customerId')` reads `context.customerId` at query time. */
export function bind(path: string, defaultValue?: JsonValue): ContextBinding {
  return defaultValue === undefined ? { $ctx: path } : { $ctx: path, default: defaultValue };
}

export function isContextBinding(value: unknown): value is ContextBinding {
  return contextBindingSchema.safeParse(value).success;
}

/** Builds a variable binding. `bindVariable('period.from')` reads one end of a date range. */
export function bindVariable(name: string, defaultValue?: JsonValue): VariableBinding {
  return defaultValue === undefined ? { $var: name } : { $var: name, default: defaultValue };
}

export function isVariableBinding(value: unknown): value is VariableBinding {
  return variableBindingSchema.safeParse(value).success;
}

const MISSING = Symbol('missing');

function lookup(context: Readonly<Record<string, unknown>>, path: string): unknown {
  // An exact key wins, so a context key that contains a dot still works.
  if (Object.hasOwn(context, path)) return context[path];
  let current: unknown = context;
  for (const part of path.split('.')) {
    if (current === null || typeof current !== 'object' || !Object.hasOwn(current, part)) {
      return MISSING;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export type ResolveResult =
  | { ok: true; params: Record<string, unknown> }
  | { ok: false; missing: string[]; missingVariables: string[] };

/**
 * Replaces each context binding with its value from `context`, and each variable binding with
 * its value from `variables`. The two never mix: `$ctx` can't read a variable and `$var` can't
 * read context. A key that's present with the value `undefined` counts as missing; `null` is a
 * value. Returns every missing context path and variable name at once, so a widget can say
 * exactly what it's waiting for.
 */
export function resolveParams(
  params: Readonly<Params>,
  context: Readonly<Record<string, unknown>>,
  variables: Readonly<Record<string, unknown>> = {},
): ResolveResult {
  const resolved: Record<string, unknown> = {};
  const missing: string[] = [];
  const missingVariables: string[] = [];
  for (const [name, value] of Object.entries(params)) {
    const variable = isVariableBinding(value);
    if (!variable && !isContextBinding(value)) {
      resolved[name] = value;
      continue;
    }
    const path = variable ? value.$var : value.$ctx;
    const found = lookup(variable ? variables : context, path);
    if (found !== MISSING && found !== undefined) {
      resolved[name] = found;
    } else if (value.default !== undefined) {
      resolved[name] = value.default;
    } else if (variable) {
      // `period.from` is waiting for the variable `period`.
      missingVariables.push(path.split('.')[0] || path);
    } else {
      missing.push(path);
    }
  }
  return missing.length + missingVariables.length > 0
    ? {
        ok: false,
        missing: [...new Set(missing)],
        missingVariables: [...new Set(missingVariables)],
      }
    : { ok: true, params: resolved };
}

/** The context paths a set of params reads, for example to tell the host what to provide. */
export function contextPaths(params: Readonly<Params>): string[] {
  const paths = Object.values(params).flatMap((value) =>
    isContextBinding(value) ? [value.$ctx] : [],
  );
  return [...new Set(paths)];
}
