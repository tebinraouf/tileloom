import type { InputComponents, InputProps } from '../input-components';

// Input components as a host app would write them, for the tests. Each marks its control with
// `data-host`, so a test can tell it from tileloom's built-in input.

export function TextInput({
  value,
  onChange,
  onBlur,
  controlProps,
  disabled,
  readOnly,
}: InputProps<'text'>) {
  return (
    <input
      {...controlProps}
      data-host="text"
      value={value}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
    />
  );
}

export function NumberInput({
  value,
  onChange,
  onBlur,
  controlProps,
  disabled,
}: InputProps<'number'>) {
  return (
    <input
      {...controlProps}
      data-host="number"
      inputMode="decimal"
      value={value ?? ''}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
      onBlur={onBlur}
    />
  );
}

export function Switch({ value, onChange, onBlur, controlProps, disabled }: InputProps<'boolean'>) {
  return (
    <button
      {...controlProps}
      type="button"
      role="switch"
      data-host="boolean"
      aria-checked={value}
      disabled={disabled}
      onClick={() => onChange(!value)}
      onBlur={onBlur}
    />
  );
}

/** A radio group: `controlProps` go on the group, which can't take focus itself. */
export function Radios({
  field,
  value,
  onChange,
  onBlur,
  controlProps,
  disabled,
}: InputProps<'select'>) {
  return (
    <div {...controlProps} role="radiogroup" data-host="select" onBlur={onBlur}>
      {!field.required && (
        <button type="button" disabled={disabled} onClick={() => onChange(null)}>
          None
        </button>
      )}
      {field.choices.map((choice) => (
        <button
          key={String(choice)}
          type="button"
          role="radio"
          aria-checked={choice === value}
          disabled={disabled}
          onClick={() => onChange(choice)}
        >
          {String(choice)}
        </button>
      ))}
    </div>
  );
}

/** Written for every field type at once, narrowing on `kind`. */
export function AnyInput(props: InputProps) {
  switch (props.kind) {
    case 'text':
      return <TextInput {...props} />;
    default:
      return (
        <output {...props.controlProps} data-host="any">
          {String(props.value)}
        </output>
      );
  }
}

export const hostInputs: InputComponents = {
  text: TextInput,
  number: NumberInput,
  boolean: Switch,
  select: Radios,
};
