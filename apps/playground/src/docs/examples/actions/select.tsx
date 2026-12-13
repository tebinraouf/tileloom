import type { InputProps } from '@tileloom/react';

// A select of your own. In your app this would wrap your design system's select or combobox.
// It draws the control only: tileloom renders the label, the help text and the error.

/** For select fields and dropdown filters. */
export function PillSelect({
  field,
  value,
  onChange,
  onBlur,
  controlProps,
  invalid,
  disabled,
  readOnly,
}: InputProps<'select'>) {
  // field.choices are what the reader sees: "North", not "north", for a dropdown filter.
  // Pass one of them back, and tileloom works out the value it stands for.
  const index = field.choices.findIndex((choice) => choice === value);

  return (
    <select
      {...controlProps}
      // The option's position stands in for its value, since choices can be numbers or booleans.
      value={index === -1 ? '' : String(index)}
      // A select has no read-only mode, so a read-only one is disabled too.
      disabled={disabled || readOnly}
      onChange={(event) => {
        const picked = event.target.value;
        onChange(picked === '' ? null : field.choices[Number(picked)]!);
      }}
      onBlur={onBlur}
      style={{
        minWidth: 0,
        minHeight: 36,
        width: '100%',
        padding: '0 10px',
        border: '1px solid currentColor',
        borderRadius: 999,
        background: 'transparent',
        color: 'inherit',
        // The browser draws the list of options, so tell it the page may be dark.
        colorScheme: 'light dark',
        font: 'inherit',
        opacity: disabled ? 0.5 : 1,
        boxShadow: invalid ? '0 0 0 2px #dc2626' : undefined,
      }}
    >
      {/* A required field starts on this line. One that isn't required can go back to it. */}
      <option value="" disabled={field.required}>
        {field.required ? 'Choose…' : 'None'}
      </option>
      {field.choices.map((choice, at) => (
        <option key={String(choice)} value={String(at)}>
          {String(choice)}
        </option>
      ))}
    </select>
  );
}
