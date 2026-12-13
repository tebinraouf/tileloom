import type { CSSProperties } from 'react';
import type { InputProps } from '@tileloom/react';

// Two input components of your own. In your app these would wrap your design system's inputs.
// Each draws the control and nothing else: tileloom renders the label, help text and error.

const BOX: CSSProperties = {
  minWidth: 0,
  minHeight: 36,
  padding: '0 10px',
  border: '1px solid currentColor',
  borderRadius: 999,
  background: 'transparent',
  color: 'inherit',
  font: 'inherit',
};

// A ring for the invalid state. A box shadow, so the browser's focus outline still shows.
const RED = '0 0 0 2px #dc2626';

// Dimmed in edit mode, where the form is a preview.
const dim = (disabled: boolean): CSSProperties => ({ opacity: disabled ? 0.5 : 1 });

/** For number fields: a field with a button on each side. */
export function Stepper({
  field,
  value,
  onChange,
  onBlur,
  controlProps,
  invalid,
  disabled,
  readOnly,
}: InputProps<'number'>) {
  const locked = disabled || readOnly;
  // field.min and field.max come from the schema's .min() and .max().
  const step = (by: number) => {
    const next = (value ?? 0) + by;
    onChange(Math.min(field.max ?? Infinity, Math.max(field.min ?? -Infinity, next)));
  };

  return (
    // minWidth 0 lets the row shrink in a narrow dialog instead of spilling out of it.
    <div style={{ display: 'flex', gap: 6, width: '100%', minWidth: 0 }}>
      <button
        type="button"
        aria-label={`Decrease ${field.label}`}
        disabled={locked}
        onClick={() => step(-1)}
        style={{ ...BOX, ...dim(disabled) }}
      >
        −
      </button>
      <input
        // The id and ARIA attributes that tie this input to tileloom's label and error.
        {...controlProps}
        inputMode="numeric"
        value={value ?? ''}
        disabled={disabled}
        readOnly={readOnly}
        // An empty field is null, not 0. Text that isn't a number is not passed on, which
        // is enough for whole numbers: a half-typed "1." or "-" would be dropped.
        onChange={(event) => {
          const text = event.target.value.trim();
          if (text === '') onChange(null);
          else if (!Number.isNaN(Number(text))) onChange(Number(text));
        }}
        onBlur={onBlur}
        style={{
          ...BOX,
          ...dim(disabled),
          flex: 1,
          width: 0,
          textAlign: 'center',
          boxShadow: invalid ? RED : undefined,
        }}
      />
      <button
        type="button"
        aria-label={`Increase ${field.label}`}
        disabled={locked}
        onClick={() => step(1)}
        style={{ ...BOX, ...dim(disabled) }}
      >
        +
      </button>
    </div>
  );
}

/** For string fields with the format "date". Your date picker goes here. */
export function DateInput({
  value,
  onChange,
  onBlur,
  controlProps,
  invalid,
  disabled,
  readOnly,
}: InputProps<'text'>) {
  return (
    <input
      {...controlProps}
      type="date"
      value={value}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
      style={{ ...BOX, ...dim(disabled), width: '100%', boxShadow: invalid ? RED : undefined }}
    />
  );
}
