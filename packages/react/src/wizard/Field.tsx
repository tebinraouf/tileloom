import { useState, type ComponentProps } from 'react';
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

/**
 * One field: the host's component for its format or type when there is one, else the built-in.
 * The wizard, the settings dialog and Edit filters (through the dashboard context) use it.
 */
export function Field(props: ComponentProps<typeof FieldInput>) {
  const { inputComponents: map = NO_INPUTS } = useDashboardContext();
  // A field keeps the kind of input it first showed. Swapping it once the frame arrives would
  // take the input, and focus with it, from under someone who is typing.
  const [Host] = useState(() => HostField);
  const builtIn = <FieldInput {...props} />;
  for (const key of [props.field.format, props.field.kind]) {
    const as = key && Object.hasOwn(map, key) ? map[key] : undefined;
    if (Host && (typeof as === 'function' || (as && typeof as === 'object'))) {
      return <Host {...props} as={as} map={map} fallback={builtIn} />;
    }
  }
  return builtIn;
}
