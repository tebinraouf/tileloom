import { useState, type ComponentProps, type ReactNode } from 'react';
import { useDashboardContext } from '../dashboard-context';
import type { InputComponents } from '../input-components';
import { FieldInput } from './FieldInput';
import type HostFieldComponent from './HostField';

// The frame around a host's input component. It is loaded once editing starts with
// `inputComponents`, or when the wizard opens with them (decision 158), and not with `lazy`: a
// field that suspended would be missing from the open dialog for a moment. A field that renders
// before it has loaded shows the built-in input.
let HostField: typeof HostFieldComponent | undefined;

/** Starts loading the host-input frame when there are input components. Safe to call again. */
export function warm(map: InputComponents | undefined): void {
  if (map && !HostField) {
    void import('./HostField').then(
      (module) => {
        HostField = module.default;
      },
      () => {},
    );
  }
}

const NO_INPUTS: InputComponents = {};

type FieldProps = ComponentProps<typeof FieldInput>;

/**
 * For a select whose `field.choices` are the texts people see and `values` the strings stored
 * behind them: props that show the text and store its value. `undefined` when two texts are the
 * same or one is blank, since a host component picks by text. A required field ignores "none".
 */
export function byText(props: FieldProps, values: readonly string[]): FieldProps | undefined {
  const texts = (props.field as { choices: readonly string[] }).choices;
  if (new Set(texts).size < texts.length || texts.some((text) => !text.trim())) return;
  return {
    ...props,
    value: texts[values.indexOf(props.value)] ?? '',
    onChange: (text) =>
      void ((text || !props.field.required) && props.onChange(values[texts.indexOf(text)] ?? '')),
  };
}

/**
 * One field: the host's component for its format or type when there is one, else the built-in.
 * The wizard, the settings dialog and Edit filters (through the dashboard context) use it.
 * Edit filters passes its own control as `fallback`, which then stands in for `FieldInput` and
 * is looked up by format alone when the field has one, and `values` for a select (`byText`).
 */
export function Field({
  fallback,
  values,
  ...props
}: FieldProps & { fallback?: ReactNode; values?: readonly string[] }) {
  const { inputComponents: map = NO_INPUTS } = useDashboardContext();
  // A field keeps the kind of input it first showed. Swapping it once the frame arrives would
  // take the input, and focus with it, from under someone who is typing.
  const [Host] = useState(() => HostField);
  const builtIn = fallback ?? <FieldInput {...props} />;
  const shown = values ? byText(props, values) : props;
  const { format, kind } = props.field;
  for (const key of fallback ? [format ?? kind] : [format, kind]) {
    const as = key && Object.hasOwn(map, key) ? map[key] : undefined;
    if (shown && Host && (typeof as === 'function' || (as && typeof as === 'object'))) {
      return <Host {...shown} as={as} map={map} fallback={builtIn} />;
    }
  }
  return builtIn;
}
