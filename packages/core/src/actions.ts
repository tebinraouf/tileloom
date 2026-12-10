/**
 * `@tileloom/core/actions`: actions a host registers so a dashboard can change data. It's a
 * separate entry point because core's main entry has no room left in its size budget
 * (decision 65).
 */
import * as z4 from 'zod/v4/core';
import { createRegistry, type Registry } from './registry';

/** What tileloom passes to an action's `run` besides the input. Mirrors `QueryContext`. */
export interface ActionContext {
  /** Aborted if the caller gives up waiting. A write may already have happened. */
  signal: AbortSignal;
  /** The `context` prop of `<Dashboard>`: tenant, user or store ids the host put there. */
  context: Readonly<Record<string, unknown>>;
}

/**
 * An action the host app registers. tileloom never writes anything itself: it calls `run` with
 * input that has been validated against `inputSchema`. Registering an action is not access
 * control, so `run` must still check permission on the server.
 */
export interface ActionDefinition<I extends z4.$ZodType = z4.$ZodType, R = unknown> {
  id: string;
  name: string;
  description?: string;
  /**
   * Zod or Zod Mini object schema. Input is validated against it before `run`.
   * Without one the action takes no input and `run` receives `{}`.
   */
  inputSchema?: I;
  /** Ids of the data sources this action changes. Default: none. */
  invalidates?: readonly string[];
  /**
   * `true` asks before running, with tileloom's default question.
   * A string is the question to ask instead. Default: false.
   */
  confirm?: boolean | string;
  run(input: z4.output<I>, context: ActionContext): Promise<R>;
}

/** Any action, whatever its input or result. */
// `any` keeps actions with different input types assignable to one list.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyAction = ActionDefinition<any, any>;

/** Identity helper, like `defineDataSource`: infers `run`'s input from `inputSchema`. */
export function defineAction<
  I extends z4.$ZodType = z4.$ZodType<Record<string, never>>,
  R = unknown,
>(definition: ActionDefinition<I, R>): ActionDefinition<I, R> {
  return definition;
}

export type ActionRegistry = Registry<AnyAction>;

/**
 * Builds the registry and checks each definition, so a broken action fails when the app starts
 * and not when a viewer submits a form.
 */
export function createActionRegistry(actions: readonly AnyAction[]): ActionRegistry {
  const registry = createRegistry(actions, (action) => action.id, 'action');
  for (const action of actions) {
    const invalidates: unknown = action.invalidates;
    if (typeof action.run !== 'function') {
      throw new TypeError(`Action "${action.id}" needs a run function.`);
    }
    if (
      invalidates !== undefined &&
      !(Array.isArray(invalidates) && invalidates.every((id) => isMessage(id) && id.trim() !== ''))
    ) {
      throw new TypeError(
        `Action "${action.id}": invalidates must be an array of data source ids, for example ["orders"].`,
      );
    }
  }
  return registry;
}

/** Messages by field. Keys are dot paths (`name`, `address.city`). */
export type ActionFieldErrors = Record<string, string[]>;

/**
 * Throw this from `run` to refuse an input the schema accepted, for example when the server
 * says a product is out of stock. The message and the per-field messages are shown to the
 * viewer, so don't put server detail in them.
 */
export class ActionError extends Error {
  constructor(
    message: string,
    readonly fieldErrors: Readonly<Record<string, string | readonly string[]>> = {},
  ) {
    super(message);
    this.name = 'ActionError';
  }
}

export interface RunActionOptions<I extends z4.$ZodType = z4.$ZodType, R = unknown> {
  action: ActionDefinition<I, R>;
  /** Untrusted. Defaults to `{}`. */
  input?: unknown;
  context?: Readonly<Record<string, unknown>>;
  signal?: AbortSignal;
}

export type ActionOutcome<R = unknown> =
  | { status: 'success'; data: R; invalidates: readonly string[] }
  | { status: 'invalid'; formErrors: string[]; fieldErrors: ActionFieldErrors }
  | { status: 'rejected'; formErrors: string[]; fieldErrors: ActionFieldErrors }
  | { status: 'error'; error: unknown }
  | { status: 'aborted' };

const isMessage = (value: unknown): value is string => typeof value === 'string' && value !== '';

/**
 * Sorts what `run` threw into an outcome. An ActionError is matched by name, because core ships
 * as ESM and CJS and a host can throw the class from one copy into the other.
 */
function failure(error: unknown, signal: AbortSignal): ActionOutcome<never> {
  if (signal.aborted) return { status: 'aborted' };
  if (!(error instanceof Error) || error.name !== 'ActionError') return { status: 'error', error };
  const given: unknown = (error as ActionError).fieldErrors;
  // Built from entries, so a key such as `__proto__` becomes an ordinary own property.
  const fieldErrors = Object.fromEntries(
    Object.entries(given && typeof given === 'object' && !Array.isArray(given) ? given : {})
      .map(([key, messages]) => [key, [messages].flat().filter(isMessage)] as const)
      .filter(([, messages]) => messages.length > 0),
  );
  return { status: 'rejected', formErrors: [error.message].filter(isMessage), fieldErrors };
}

/**
 * Runs one action: validates the input (applying the schema's defaults), calls `run` and
 * reports how it ended. It never rejects, because every ending is a state a form has to show:
 * `invalid` (the schema refused the input and `run` was not called), `rejected` (`run` threw an
 * ActionError), `error` (anything else was thrown), `aborted` or `success`. Called without
 * options, or without an action, it resolves to `error` too.
 *
 * It doesn't look at `confirm`, and it knows nothing about edit mode. Asking first, and not
 * running actions while a dashboard is being edited, are the caller's job.
 */
export async function runAction<I extends z4.$ZodType, R>(
  options: RunActionOptions<I, R>,
): Promise<ActionOutcome<R>> {
  // Stays this signal if `options` can't be read, so that ending is `error` and not `aborted`.
  let signal = new AbortController().signal;
  try {
    if (!options?.action) {
      throw new TypeError(
        'runAction needs an options object with an action, for example runAction({ action, input }).',
      );
    }
    const { action, context = {} } = options;
    signal = options.signal ?? signal;
    // Without a schema nothing was validated, so nothing the caller passed reaches `run`.
    let input: unknown = {};
    if (action.inputSchema) {
      const parsed = await z4.safeParseAsync(action.inputSchema, options.input ?? {});
      if (!parsed.success) {
        const formErrors: string[] = [];
        const byField = new Map<string, string[]>();
        for (const issue of parsed.error.issues) {
          const key = issue.path.map(String).join('.');
          if (issue.path.length === 0) formErrors.push(issue.message);
          else byField.set(key, [...(byField.get(key) ?? []), issue.message]);
        }
        return { status: 'invalid', formErrors, fieldErrors: Object.fromEntries(byField) };
      }
      input = parsed.data;
    }
    if (signal.aborted) return { status: 'aborted' };
    const data = await action.run(input as z4.output<I>, { signal, context });
    // Reported even if the signal aborted meanwhile: the write happened, so the caller refetches.
    // A copy, so a caller that changes the list can't change what the next run refetches.
    const invalidates = Array.isArray(action.invalidates) ? [...action.invalidates] : [];
    return { status: 'success', data, invalidates };
  } catch (error) {
    try {
      return failure(error, signal);
    } catch {
      // The thrown value itself misbehaved (a throwing getter, say).
      return { status: 'error', error };
    }
  }
}
