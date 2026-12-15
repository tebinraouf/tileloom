import { useId } from 'react';
import type { FormField } from '@tileloom/core/forms';
import { inputBase, inputClass } from '../lib/utils';

// Formats whose native input type has the same name and gives a value the schema accepts.
const NATIVE: (string | undefined)[] = ['email', 'url', 'date'];

interface FieldInputProps {
  field: FormField;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Shows the value without letting it change. Meant for a text field. */
  readOnly?: boolean;
}

/** One generated form control: a text or number input, a checkbox or a select. */
export function FieldInput({ field, value, error, onChange, onBlur, readOnly }: FieldInputProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy =
    [field.description && helpId, error && errorId].filter(Boolean).join(' ') || undefined;
  const common = {
    id,
    onBlur,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
    'aria-required': field.required || undefined,
  };

  let control;
  if (field.kind === 'boolean') {
    control = (
      <input
        {...common}
        type="checkbox"
        checked={value === 'true'}
        onChange={(event) => onChange(String(event.target.checked))}
        className="tl:size-4 tl:accent-current"
      />
    );
  } else if (field.kind === 'select') {
    control = (
      <select
        {...common}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      >
        {!field.required && <option value="" />}
        {field.required && value === '' && <option value="" disabled />}
        {field.choices.map((choice) => (
          <option key={String(choice)} value={String(choice)}>
            {String(choice)}
          </option>
        ))}
      </select>
    );
  } else {
    control = (
      <input
        {...common}
        type={
          field.kind === 'number' ? 'number' : NATIVE.includes(field.format) ? field.format : 'text'
        }
        dir={field.format === 'email' || field.format === 'url' ? 'ltr' : undefined}
        inputMode={field.kind === 'number' ? 'decimal' : undefined}
        min={field.kind === 'number' ? field.min : undefined}
        max={field.kind === 'number' ? field.max : undefined}
        step={field.kind === 'number' && field.integer ? 1 : 'any'}
        value={value}
        readOnly={readOnly}
        onChange={(event) => onChange(event.target.value)}
        className={readOnly ? `${inputBase} tl:bg-muted` : inputClass}
      />
    );
  }

  const label = (
    <label htmlFor={id} className="tl:font-medium">
      {field.label}
    </label>
  );
  return (
    <div className="tl:flex tl:flex-col tl:gap-1.5 tl:text-sm">
      {field.kind === 'boolean' ? (
        <div className="tl:flex tl:items-center tl:gap-2">
          {control}
          {label}
        </div>
      ) : (
        <>
          {label}
          {control}
        </>
      )}
      {field.description && (
        <p id={helpId} className="tl:text-xs tl:text-muted-foreground">
          {field.description}
        </p>
      )}
      {error && (
        <p id={errorId} className="tl:text-xs tl:text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
