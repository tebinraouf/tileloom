import type { FormField } from '@tileloom/core/forms';
import type { JsonValue } from '@tileloom/core';
import type { Labels } from '../labels';

/**
 * The wizard keeps every value as the string its input shows, so one form can hold fields that
 * come and go with the chosen widget type and data source. These helpers convert both ways.
 */
export function initialValue(field: FormField): string {
  if (field.defaultValue !== undefined) return String(field.defaultValue);
  return field.kind === 'boolean' ? 'false' : '';
}

/**
 * The string an input shows for a saved value, used when the wizard reopens an existing widget.
 * A value the field can't show, such as an object, falls back to the field's starting value.
 */
export function rawValue(field: FormField, value: unknown): string {
  if (field.kind === 'boolean' && typeof value === 'boolean') return String(value);
  if (field.kind === 'number' && typeof value === 'number') return String(value);
  if (field.kind === 'text' && typeof value === 'string') return value;
  if (field.kind === 'select' && field.choices.some((choice) => choice === value)) {
    return String(value);
  }
  return initialValue(field);
}

/** The value to save, or `undefined` to leave the key out (and let the schema default apply). */
export function parseValue(field: FormField, raw: string): JsonValue | undefined {
  if (field.kind === 'boolean') return raw === 'true';
  if (raw.trim() === '') return undefined;
  if (field.kind === 'number') return Number(raw);
  if (field.kind === 'select') return field.choices.find((choice) => String(choice) === raw);
  return raw;
}

/** The error to show under a field, or `undefined` when the value is fine. */
export function checkValue(field: FormField, raw: string, labels: Labels): string | undefined {
  if (field.kind === 'boolean') return undefined;
  if (raw.trim() === '') return field.required ? labels.fieldRequired : undefined;
  if (field.kind !== 'number') return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value)) return labels.notANumber;
  if (field.integer && !Number.isInteger(value)) return labels.wholeNumber;
  if (field.min !== undefined && value < field.min) return labels.atLeast(field.min);
  if (field.max !== undefined && value > field.max) return labels.atMost(field.max);
  return undefined;
}

/** Builds the object to save from a list of fields and their raw values. */
export function collect(
  fields: readonly FormField[],
  raw: readonly string[],
): Record<string, JsonValue> {
  const result: Record<string, JsonValue> = {};
  fields.forEach((field, index) => {
    const value = parseValue(field, raw[index] ?? '');
    if (value !== undefined) result[field.key] = value;
  });
  return result;
}
