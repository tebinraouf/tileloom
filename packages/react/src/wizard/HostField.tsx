import {
  Component,
  isValidElement,
  useEffect,
  useId,
  useRef,
  type ComponentType,
  type ReactNode,
} from 'react';
import type { FormField } from '@tileloom/core/forms';
import type { InputComponent, InputProps, InputValues } from '../input-components';
import type { FieldInput } from './FieldInput';

// This file imports no tileloom code, only types. The bundler puts code that more than one built
// file needs into a `chunk-*` file. If `index.js` reaches that file, it is part of the initial
// load that every dashboard downloads (decision 168). If only lazy files reach it, only the
// dashboards that load one of them download it, and the "shared lazy chunks" entry counts it.
// Either way an import moves code between chunks and changes their budgets (decision 158). So
// `isDev` is repeated from `../dev`, and the built-in input arrives as the `fallback` prop.
declare const process: { env: Record<string, string | undefined> };
const isDev: boolean = (() => {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
})();

type HostValue = InputValues[FormField['kind']];

/** The value a host component is given for a field's stored string. */
export function toHostValue(field: FormField, raw: string): HostValue {
  if (field.kind === 'text') return raw;
  if (field.kind === 'boolean') return raw === 'true';
  // A blank string is "no value" to the form, also for a select with a blank choice.
  if (raw.trim() === '') return null;
  if (field.kind === 'select')
    return field.choices.find((choice) => String(choice) === raw) ?? null;
  const number = Number(raw);
  return Number.isNaN(number) ? null : number;
}

/**
 * The string to store for what a host component passed to `onChange`, or `undefined` when the
 * value is of the wrong type. The usual mistake is passing the DOM event.
 */
export function fromHostValue(field: FormField, value: unknown): string | undefined {
  if (field.kind === 'text') return typeof value === 'string' ? value : undefined;
  if (field.kind === 'boolean') return typeof value === 'boolean' ? String(value) : undefined;
  if (value === null) return '';
  if (field.kind === 'number') return typeof value === 'number' ? String(value) : undefined;
  return (field.choices as readonly unknown[]).includes(value) ? String(value) : undefined;
}

const EXPECTED = {
  text: 'a string',
  number: 'a number or null',
  boolean: 'true or false',
  select: 'one of its choices or null',
};
const MISNAMED: Record<string, string> = {
  string: 'text',
  checkbox: 'boolean',
  bool: 'boolean',
  enum: 'select',
  int: 'number',
  integer: 'number',
};
const FOCUSABLE =
  'input, select, textarea, button, [tabindex]:not([tabindex="-1"]), [contenteditable]';

// Developer messages already shown, per `inputComponents` object.
const shown = new WeakMap<object, Set<string>>();
function warnOnce(map: object, id: string, ...message: unknown[]) {
  const ids = shown.get(map) ?? new Set();
  shown.set(map, ids);
  if (ids.has(id)) return;
  ids.add(id);
  console.error(...message);
}

/** An element (`<MyInput />`) is an object too, but it can't be rendered as a component. */
const isComponent = (value: unknown): boolean =>
  typeof value === 'function' ||
  (typeof value === 'object' && value !== null && !isValidElement(value));

interface BoundaryProps {
  as: unknown;
  fallback: ReactNode;
  onError: (error: unknown) => void;
  children: ReactNode;
}

/** Shows the built-in input when the host component throws, until a different one is passed. */
class Boundary extends Component<BoundaryProps, { as: unknown; failed: boolean }> {
  override state = { as: this.props.as, failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(props: BoundaryProps, state: { as: unknown }) {
    return props.as === state.as ? null : { as: props.as, failed: false };
  }
  override componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

type FieldInputProps = Parameters<typeof FieldInput>[0];
interface HostFieldProps extends FieldInputProps {
  /** The host's component for this field. */
  as: InputComponent;
  /** The `inputComponents` object `as` came from. */
  map: object;
  /** The built-in input for the same field, shown when `as` can't be rendered. */
  fallback: ReactNode;
  disabled?: boolean;
}

/**
 * One generated form control drawn by the host's component. It is a file of its own, so that
 * dashboards without `inputComponents` never download it (decision 158). The frame around it
 * (label, help text, error) is the same as `FieldInput`'s, copied here and not imported, for the
 * reason at the top of this file.
 */
export default function HostField(props: HostFieldProps) {
  const { as, map, fallback } = props;
  const { key } = props.field;

  useEffect(() => {
    if (!isDev) return;
    for (const [name, entry] of Object.entries(map)) {
      // `{ date: flag ? DateInput : undefined }` is a way to leave a key out, not a mistake.
      if (entry === undefined) continue;
      if (!isComponent(entry)) {
        warnOnce(
          map,
          `component:${name}`,
          `tileloom: inputComponents["${name}"] is not a component, so the built-in input is used. Pass the component itself (MyInput), not an element (<MyInput />).`,
        );
      } else if (Object.hasOwn(MISNAMED, name)) {
        warnOnce(
          map,
          `key:${name}`,
          `tileloom: inputComponents has a "${name}" key, but no field type has that name. Field types are text, number, boolean and select. Did you mean "${MISNAMED[name]}"?`,
        );
      }
    }
  }, [map]);

  if (!isComponent(as)) return fallback;
  return (
    <Boundary
      as={as}
      fallback={fallback}
      onError={(thrown) => {
        if (isDev) {
          warnOnce(
            map,
            `threw:${key}`,
            `tileloom: the input component for "${key}" threw while rendering. The built-in input is shown instead.`,
            thrown,
          );
        }
      }}
    >
      <Frame {...props} />
    </Boundary>
  );
}

function Frame({
  field,
  value,
  error,
  onChange,
  onBlur,
  readOnly = false,
  as,
  map,
  disabled = false,
}: HostFieldProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const slot = useRef<HTMLDivElement>(null);
  const Host = as as ComponentType<InputProps>;
  const hostProps = {
    kind: field.kind,
    field,
    value: toHostValue(field, value),
    onChange: (next: unknown) => {
      const raw = fromHostValue(field, next);
      if (raw !== undefined) onChange(raw);
      else if (isDev) {
        warnOnce(
          map,
          `change:${field.key}`,
          `tileloom: the input component for "${field.key}" called onChange with ${next === null ? 'null' : typeof next}, but a ${field.kind} field takes ${EXPECTED[field.kind]}. The change was ignored.`,
        );
      }
    },
    onBlur: () => onBlur?.(),
    controlProps: {
      id,
      'aria-labelledby': labelId,
      'aria-describedby':
        [field.description && helpId, error && errorId].filter(Boolean).join(' ') || undefined,
      'aria-invalid': error ? true : undefined,
      'aria-required': field.required || undefined,
    },
    invalid: Boolean(error),
    disabled,
    readOnly,
  } as InputProps;

  const control = (
    <div ref={slot} className="tl:min-w-0">
      <Host {...hostProps} />
    </div>
  );
  const label = (
    <label
      id={labelId}
      htmlFor={id}
      // A native control takes focus from `htmlFor`. A custom one (a div with a role) doesn't.
      onClick={() => {
        const target = document.getElementById(id);
        (target?.matches(FOCUSABLE)
          ? target
          : (slot.current?.querySelector<HTMLElement>(FOCUSABLE) ?? target)
        )?.focus();
      }}
      className="tl:font-medium"
    >
      {field.label}
    </label>
  );
  return (
    <div
      data-tl-invalid={error ? id : undefined}
      className="tl:flex tl:flex-col tl:gap-1.5 tl:text-sm"
    >
      {field.kind === 'boolean' ? (
        <div className="tl:flex tl:flex-wrap tl:items-center tl:gap-2">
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
