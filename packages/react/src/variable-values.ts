import { isVariableValue, type DashboardVariable, type VariableValue } from '@tileloom/core';

/** True when two variable values are the same. Date ranges are compared by their two ends. */
export function sameValue(a: VariableValue | undefined, b: VariableValue | undefined): boolean {
  if (typeof a === 'object' && typeof b === 'object') return a.from === b.from && a.to === b.to;
  return a === b;
}

/** Reads one value by own key, so a variable named `constructor` isn't found on the prototype. */
export function valueOf(
  values: Readonly<Record<string, VariableValue>>,
  name: string,
): VariableValue | undefined {
  return Object.hasOwn(values, name) ? values[name] : undefined;
}

/**
 * Copies what a host passed as `initialVariables`. It may come straight from `JSON.parse`, so
 * anything that isn't an object counts as nothing, and only own keys are kept.
 */
export function seedValues(initial: unknown): Record<string, unknown> {
  return typeof initial === 'object' && initial !== null
    ? Object.fromEntries(Object.entries(initial))
    : {};
}

/**
 * The value of each declared variable, in declaration order: what the viewer or
 * `initialVariables` set, when it fits the declaration, and otherwise the declared default (`''`
 * for a text variable without one). A variable with no value is left out. `set` is untrusted,
 * so it is read by own key only and nothing in it reaches the result without being checked.
 */
export function variableValues(
  variables: readonly DashboardVariable[] = [],
  set: Readonly<Record<string, unknown>> = {},
): Record<string, VariableValue> {
  return Object.fromEntries(
    variables.flatMap((variable): [string, VariableValue][] => {
      const given = Object.hasOwn(set, variable.name) ? set[variable.name] : undefined;
      const value = isVariableValue(variable, given)
        ? given
        : (variable.default ?? (variable.type === 'text' ? '' : undefined));
      if (value === undefined) return [];
      // A date range is copied, so the result never shares an object with the host or the
      // dashboard JSON and carries no keys beyond its two ends.
      return [
        [variable.name, typeof value === 'object' ? { from: value.from, to: value.to } : value],
      ];
    }),
  );
}
