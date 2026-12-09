import * as z from 'zod/mini';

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

/** A saved param: a literal JSON value or a context binding. */
export type ParamValue = JsonValue | ContextBinding;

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

export const contextBindingSchema = z.strictObject({
  $ctx: z.string().check(z.minLength(1)),
  default: z.optional(jsonValueSchema),
});

// A binding is tried first, so `{ "$ctx": ... }` is always read as one.
export const paramValueSchema = z.union([contextBindingSchema, jsonValueSchema]);

export const paramsSchema = z.record(z.string(), paramValueSchema);

/** Builds a binding. `bind('customerId')` reads `context.customerId` at query time. */
export function bind(path: string, defaultValue?: JsonValue): ContextBinding {
  return defaultValue === undefined ? { $ctx: path } : { $ctx: path, default: defaultValue };
}

export function isContextBinding(value: unknown): value is ContextBinding {
  return contextBindingSchema.safeParse(value).success;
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
  { ok: true; params: Record<string, unknown> } | { ok: false; missing: string[] };

/**
 * Replaces each context binding with its value from `context`. A key that's present with the
 * value `undefined` counts as missing; `null` is a value. Returns every missing path at once,
 * so a widget can say exactly what it's waiting for.
 */
export function resolveParams(
  params: Readonly<Params>,
  context: Readonly<Record<string, unknown>>,
): ResolveResult {
  const resolved: Record<string, unknown> = {};
  const missing: string[] = [];
  for (const [name, value] of Object.entries(params)) {
    if (!isContextBinding(value)) {
      resolved[name] = value;
      continue;
    }
    const found = lookup(context, value.$ctx);
    if (found !== MISSING && found !== undefined) {
      resolved[name] = found;
    } else if (value.default !== undefined) {
      resolved[name] = value.default;
    } else {
      missing.push(value.$ctx);
    }
  }
  return missing.length > 0
    ? { ok: false, missing: [...new Set(missing)] }
    : { ok: true, params: resolved };
}

/** The context paths a set of params reads, for example to tell the host what to provide. */
export function contextPaths(params: Readonly<Params>): string[] {
  const paths = Object.values(params).flatMap((value) =>
    isContextBinding(value) ? [value.$ctx] : [],
  );
  return [...new Set(paths)];
}
