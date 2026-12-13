import type { InputProps } from '@tileloom/react';

// One input component for two field types. In your app this would wrap your design system's
// text input. It draws the control only: tileloom renders the label, the help text and the error.

/** For text fields and number fields. */
export function BoxInput(props: InputProps<'text' | 'number'>) {
  // What both kinds share. kind isn't an HTML attribute, so it is not spread on the input.
  const shared = {
    ...props.controlProps,
    disabled: props.disabled,
    readOnly: props.readOnly,
    onBlur: props.onBlur,
    style: {
      minWidth: 0,
      minHeight: 36,
      width: '100%',
      padding: '0 10px',
      border: '1px solid currentColor',
      borderRadius: 999,
      background: 'transparent',
      color: 'inherit',
      font: 'inherit',
      opacity: props.disabled ? 0.5 : 1,
      // A ring for the invalid state. A box shadow, so the browser's focus outline still shows.
      boxShadow: props.invalid ? '0 0 0 2px #dc2626' : undefined,
    },
  };

  // kind is the field's type. Inside each case, value and onChange have that type's types.
  switch (props.kind) {
    case 'text':
      return (
        <input
          {...shared}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
        />
      );
    case 'number':
      return (
        <input
          {...shared}
          inputMode="decimal"
          value={props.value ?? ''}
          // An empty box is null, not 0. Text that isn't a number is not passed on.
          onChange={(event) => {
            const text = event.target.value.trim();
            if (text === '') props.onChange(null);
            else if (!Number.isNaN(Number(text))) props.onChange(Number(text));
          }}
        />
      );
  }
  // kind is optional in the type, for props you build yourself. tileloom always sets it.
  return null;
}
