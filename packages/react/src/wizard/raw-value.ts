import type { FormField } from '@tileloom/core/forms';
import { initialValue } from './form-values';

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
