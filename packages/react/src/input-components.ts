import type { ComponentType } from 'react';
import type { FormField } from '@tileloom/core/forms';

/** The value an input component gets and gives back, by field type. */
export interface InputValues {
  /** `''` when empty. */
  text: string;
  /** `null` when empty. */
  number: number | null;
  boolean: boolean;
  /** One of `field.choices`, or `null` when nothing is chosen. */
  select: string | number | boolean | null;
}

/**
 * What tileloom passes to an input component from `inputComponents`. The component draws the
 * control only: tileloom renders the label, the help text and the error around it. Name the
 * field type the component is for (`InputProps<'text'>`) to get its `value` and `onChange`
 * types. Without one, the props are the union of all four: switch on `kind` to narrow them.
 */
export type InputProps<K extends FormField['kind'] = FormField['kind']> = K extends unknown
  ? {
      /** The field's type, the same as `field.kind`. Switch on it to narrow `value` and `onChange`. */
      kind?: K;
      /** The field's label, description, required, kind, format, and choices, min, max or integer. */
      field: Extract<FormField, { kind: K }>;
      value: InputValues[K];
      onChange: (value: InputValues[K]) => void;
      /** Call when focus leaves the control. Validation runs on blur. */
      onBlur: () => void;
      /** Spread these on the one element that takes focus. */
      controlProps: {
        id: string;
        'aria-labelledby': string;
        'aria-describedby': string | undefined;
        'aria-invalid': true | undefined;
        'aria-required': true | undefined;
      };
      invalid: boolean;
      /** True in edit mode, where the form is a preview. */
      disabled: boolean;
      /** True for a bound value, and while a confirm question is open or the action runs. */
      readOnly: boolean;
    }
  : never;

/** A component written for one field type, or for all of them. */
export type InputComponent<K extends FormField['kind'] = FormField['kind']> = K extends unknown
  ? ComponentType<InputProps<K>>
  : never;

/**
 * Input components for generated forms, the filter bar and the text and number boxes of the
 * editing dialogs. The keys `text`, `number`, `boolean` and `select` are
 * field types; any other key is a format named in a schema, such as `date` or `email`. A format
 * wins over the field's type. A key that no field uses is ignored.
 */
export interface InputComponents {
  readonly text?: InputComponent<'text'>;
  readonly number?: InputComponent<'number'>;
  readonly boolean?: InputComponent<'boolean'>;
  readonly select?: InputComponent<'select'>;
  readonly [format: string]: InputComponent | undefined;
}
