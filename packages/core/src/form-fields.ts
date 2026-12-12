import { globalRegistry, type $ZodType, type $ZodTypes } from 'zod/v4/core';
import type { JsonValue } from './bindings';
import type { DashboardVariable } from './dashboard';

interface BaseField {
  key: string;
  /** The schema's `title` metadata, or the key. */
  label: string;
  /** The schema's `description` metadata, shown as help text. */
  description?: string;
  /** False when the field is optional or has a default. */
  required: boolean;
  /** The schema default, used as the form's starting value. */
  defaultValue?: JsonValue;
  /**
   * The schema's `format` metadata, or else a string schema's own format (`email`, `date`,
   * `url`…). The host app can give its own input component for a format.
   */
  format?: string;
}

export type FormField =
  | (BaseField & { kind: 'text' })
  | (BaseField & { kind: 'number'; min?: number; max?: number; integer: boolean })
  | (BaseField & { kind: 'boolean' })
  | (BaseField & { kind: 'select'; choices: readonly (string | number | boolean)[] });

export interface FormDescription {
  fields: FormField[];
  /**
   * Keys the form can't edit (arrays, nested objects, unions of objects…). They keep their
   * schema default; a required one without a default means the widget type must be set up in
   * code rather than through a form.
   */
  unsupported: string[];
}

interface Unwrapped {
  schema: $ZodTypes;
  required: boolean;
  defaultValue?: unknown;
  title?: string;
  description?: string;
  format?: string;
}

/** Strips optional, default, nullable and similar wrappers, collecting what they say. */
function unwrap(start: $ZodType): Unwrapped {
  const result: Unwrapped = { schema: start as $ZodTypes, required: true };
  for (;;) {
    const meta = globalRegistry.get(result.schema);
    result.title ??= typeof meta?.title === 'string' ? meta.title : undefined;
    result.description ??= typeof meta?.description === 'string' ? meta.description : undefined;
    result.format ??= typeof meta?.format === 'string' ? meta.format : undefined;
    const def = result.schema._zod.def;
    switch (def.type) {
      case 'optional':
      case 'nullable':
        result.required = false;
        result.schema = def.innerType as $ZodTypes;
        break;
      case 'default':
      case 'prefault':
        result.required = false;
        result.defaultValue ??= def.defaultValue;
        result.schema = def.innerType as $ZodTypes;
        break;
      case 'readonly':
      case 'nonoptional':
        result.schema = def.innerType as $ZodTypes;
        break;
      default:
        return result;
    }
  }
}

type Primitive = string | number | boolean;
const isPrimitive = (value: unknown): value is Primitive =>
  ['string', 'number', 'boolean'].includes(typeof value);

/** The values of a literal or a union of literals, or `null` when it is anything else. */
function literalChoices(schema: $ZodTypes): Primitive[] | null {
  const def = schema._zod.def;
  if (def.type === 'literal') {
    return def.values.every(isPrimitive) ? (def.values as Primitive[]) : null;
  }
  if (def.type === 'union') {
    const choices: Primitive[] = [];
    for (const option of def.options) {
      const values = literalChoices(option as $ZodTypes);
      if (!values) return null;
      choices.push(...values);
    }
    return choices;
  }
  return null;
}

function numberBounds(schema: $ZodTypes) {
  const bounds: { min?: number; max?: number; integer: boolean } = { integer: false };
  for (const check of schema._zod.def.checks ?? []) {
    const def = check._zod.def as { check: string; value?: unknown; format?: string };
    if (def.check === 'number_format' && def.format?.includes('int')) bounds.integer = true;
    if (def.check === 'greater_than' && typeof def.value === 'number') bounds.min = def.value;
    if (def.check === 'less_than' && typeof def.value === 'number') bounds.max = def.value;
  }
  // z.int() is a number schema whose own def carries the integer format.
  const own = schema._zod.def as { format?: string };
  if (own.format?.includes('int')) bounds.integer = true;
  return bounds;
}

// Checks that Zod also files under `string_format` but that say nothing about the input to show.
const PATTERN_CHECKS = ['regex', 'lowercase', 'uppercase', 'includes', 'starts_with', 'ends_with'];

/** A string schema's format: `z.email()` carries it itself, `z.string().email()` in a check. */
function stringFormat(schema: $ZodTypes): string | undefined {
  type Format = { check?: string; format?: unknown };
  const def = schema._zod.def as Format & { checks?: { _zod: { def: Format } }[] };
  for (const { check, format } of [def, ...(def.checks ?? []).map((entry) => entry._zod.def)]) {
    if (check === 'string_format' && typeof format === 'string' && !PATTERN_CHECKS.includes(format))
      return format;
  }
  return undefined;
}

/**
 * Describes an object schema as flat form fields: text, number, checkbox and select. A widget
 * type's `optionsSchema` and a data source's `paramsSchema` both go through this, so forms
 * are generated, not hand-written. Works with Zod and Zod Mini schemas.
 */
export function describeFields(schema: $ZodType | undefined): FormDescription {
  const description: FormDescription = { fields: [], unsupported: [] };
  if (!schema) return description;
  const root = unwrap(schema).schema;
  if (root._zod.def.type !== 'object') return description;

  for (const [key, child] of Object.entries(root._zod.def.shape)) {
    const unwrapped = unwrap(child);
    const { schema: inner, required, defaultValue, title, description: help } = unwrapped;
    const def = inner._zod.def;
    const format = unwrapped.format ?? (def.type === 'string' ? stringFormat(inner) : undefined);
    const base: BaseField = {
      key,
      label: title ?? key,
      required,
      ...(help !== undefined && { description: help }),
      ...(defaultValue !== undefined && { defaultValue: defaultValue as JsonValue }),
      ...(format !== undefined && { format }),
    };
    const choices = literalChoices(inner);
    if (def.type === 'string') description.fields.push({ ...base, kind: 'text' });
    else if (def.type === 'number') {
      description.fields.push({ ...base, kind: 'number', ...numberBounds(inner) });
    } else if (def.type === 'boolean') description.fields.push({ ...base, kind: 'boolean' });
    else if (def.type === 'enum') {
      description.fields.push({ ...base, kind: 'select', choices: Object.values(def.entries) });
    } else if (choices) description.fields.push({ ...base, kind: 'select', choices });
    else description.unsupported.push(key);
  }
  return description;
}

/**
 * The context keys a param can be bound to: those whose values the param accepts. A text param
 * takes text keys and selects of strings, a select takes selects whose choices it all allows,
 * and numbers and checkboxes take keys of the same kind. `context` is `describeFields` run on
 * the dashboard's `contextSchema`.
 */
export function bindableKeys(param: FormField, context: readonly FormField[]): FormField[] {
  return context.filter((key) => {
    if (param.kind === 'text') {
      return (
        key.kind === 'text' ||
        (key.kind === 'select' && key.choices.every((choice) => typeof choice === 'string'))
      );
    }
    if (param.kind === 'select') {
      return key.kind === 'select' && key.choices.every((choice) => param.choices.includes(choice));
    }
    return key.kind === param.kind;
  });
}

export interface BindableVariable {
  /** What goes in `$var`: the name, or `name.from` / `name.to`. */
  ref: string;
  variable: DashboardVariable;
  part?: 'from' | 'to';
}

/**
 * The variables a param can be bound to, in declaration order. A text param takes text and
 * select variables and either end of a date range, a number param takes number variables, and a
 * select param takes select variables whose options it all allows. A checkbox takes none.
 */
export function bindableVariables(
  param: FormField,
  variables: readonly DashboardVariable[],
): BindableVariable[] {
  return variables.flatMap((variable): BindableVariable[] => {
    const { name, type } = variable;
    if (type === 'dateRange') {
      return param.kind === 'text'
        ? (['from', 'to'] as const).map((part) => ({ ref: `${name}.${part}`, variable, part }))
        : [];
    }
    const fits =
      param.kind === 'text'
        ? type !== 'number'
        : param.kind === 'number'
          ? type === 'number'
          : param.kind === 'select' &&
            type === 'select' &&
            variable.options.every((option) => param.choices.includes(option.value));
    return fits ? [{ ref: name, variable }] : [];
  });
}
