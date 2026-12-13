import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { DashboardVariable, VariableValue } from '@tileloom/core';
import type { Draft, EditEvent } from './FilterBar';
import type { InputComponent, InputComponents } from './input-components';
import type { Labels } from './labels';
import type HostFieldComponent from './wizard/HostField';

// The filter bar's adapter for the host's input components (decision 188). Like HostField.tsx,
// this file imports no tileloom code, only types: a module shared with index.js or another lazy
// file would be split into a `chunk-*` file that every dashboard loads (decision 158). So
// `isDev` and the value lookup are repeated, class names are plain strings, and HostField
// arrives through `import()`.
declare const process: { env: Record<string, string | undefined> };
const isDev: boolean = (() => {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
})();

// Set once the frame has arrived, so a filter bar mounted later starts with it.
let HostField: typeof HostFieldComponent | undefined;

// The filters a developer message was shown for, per `inputComponents` object. A filter has at
// most one kind of message: one is for dropdowns, the other for date ranges.
const shown = new WeakMap<object, Set<string>>();
function warnOnce(map: object, name: string, message: string) {
  const names = shown.get(map) ?? new Set();
  shown.set(map, names);
  if (!names.has(name)) console.error(message);
  names.add(name);
}

/**
 * Runs `then` once focus is outside every filter bar, so no field is replaced while in use. It
 * looks again every quarter second until then, which costs fewer bytes than following focus.
 */
const whenOutside = (then: () => void): unknown =>
  document.activeElement?.closest('.tl-filters') ? setTimeout(whenOutside, 250, then) : then();

/**
 * The host's component for a filter, or `undefined` for the built-in field. Own keys only, and a
 * value that is neither a function nor an object counts as absent (decision 154). A date range
 * uses `date` for each end and never `text`. A dropdown whose options can't be told apart by
 * their text keeps the built-in one, since the host's component is given the texts.
 */
function pick(map: InputComponents | undefined, variable: DashboardVariable) {
  const key = variable.type === 'dateRange' ? 'date' : variable.type;
  const as = map && Object.hasOwn(map, key) ? map[key] : undefined;
  if (typeof as !== 'function' && !(as && typeof as === 'object')) return undefined;
  if (variable.type === 'select') {
    const texts = variable.options.map((option) => option.label ?? option.value);
    const twin = texts.find((text, index) => texts.indexOf(text) !== index);
    if (twin !== undefined) {
      if (isDev) {
        warnOnce(
          map!,
          variable.name,
          `tileloom: the "${variable.name}" filter has two options that show the same text ("${twin}"), so it keeps the built-in dropdown.`,
        );
      }
      return undefined;
    }
    // A blank text reads as "nothing chosen" in the host's component.
    if (texts.some((text) => !text.trim())) return undefined;
  }
  return as;
}

/** What the filter bar renders from. Timers and handlers read the newest copy of it. */
export interface FilterBarState {
  variableDefinitions: readonly DashboardVariable[];
  drafts: ReadonlyMap<string, Draft>;
  errors: ReadonlyMap<string, string>;
  labels: Labels;
  onCommit: (variable: DashboardVariable, value: VariableValue | undefined) => void;
  values: Readonly<Record<string, VariableValue>>;
  map: InputComponents | undefined;
}

interface HostFiltersProps {
  now: FilterBarState;
  /** The built-in field of each variable, in order. */
  fields: ReactNode[];
  edit: (variable: DashboardVariable, parts: readonly string[], event: EditEvent) => void;
  flush: (name: string, left: boolean) => void;
}

/** Reports that the host's component couldn't be rendered. */
function Failed({ onFail }: { onFail: () => void }) {
  useEffect(onFail);
  return null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NOT_TEXT = /^(button|submit|reset|checkbox|radio)$/;

/**
 * The filter bar's fields, each drawn by the host's component when the map has one for its type,
 * else the built-in field. Returned without a wrapper, so the fields stay direct children of
 * `.tl-filters` for its narrow layout. tileloom keeps the label, error, draft, debounce,
 * validation and announcements; the component draws the control only.
 */
export function HostFilters({ now, fields, edit, flush }: HostFiltersProps) {
  const { variableDefinitions, labels, values, onCommit } = now;
  const map = now.map!;
  const id = useId();
  const [Frame, setFrame] = useState(() => HostField);
  // The component that threw, by filter. That filter shows its built-in field until another
  // component is passed.
  const [failed, setFailed] = useState<ReadonlyMap<string, unknown>>(new Map());
  // True during an IME composition, when nothing is applied; its end schedules the change.
  const composing = useRef(false);
  // The filter bar and the index of the field that last had focus. When a component throws
  // while its control has focus, the control is removed and focus falls to <body>; the built-in
  // field then takes it. Leaving the field isn't tracked: the browser reports a removed control
  // as a blur too, and the check for <body> keeps focus from being moved from anywhere else.
  const focus = useRef<[Element, number]>(undefined);
  const refocus = useRef<[Element, number]>(undefined);
  const picks = variableDefinitions.map((variable) => pick(map, variable));
  const wanted = picks.some(Boolean);

  // The frame is only downloaded when some filter has a component.
  useEffect(() => {
    if (Frame || !wanted) return;
    void import('./wizard/HostField').then(
      (module) => {
        HostField = module.default;
        whenOutside(() => setFrame(() => module.default));
      },
      () => {},
    );
  }, [Frame, wanted, map]);

  useEffect(() => {
    const [bar, index] = refocus.current ?? [];
    refocus.current = undefined;
    if (document.activeElement === document.body) {
      bar?.children[index!]?.querySelector<HTMLElement>('input, select')?.focus();
    }
  }, [failed]);

  const host = (variable: DashboardVariable, index: number, as: InputComponent) => {
    const Host = Frame!;
    const { name } = variable;
    const label = variable.label ?? name;
    const value = Object.hasOwn(values, name) ? values[name] : undefined;
    const draft = now.drafts.get(name);
    const error = now.errors.get(name);
    // A variable with a default always has a value, so its field can't be left empty.
    const required = variable.default !== undefined;
    const groupId = `${id}${index}`;
    // Hands `edit` a stand-in for the input event it reads (decision 188).
    const change = (parts: readonly string[]) =>
      edit(variable, parts, {
        currentTarget: { validity: {} },
        nativeEvent: { isComposing: composing.current },
      });
    const common = {
      as,
      map,
      error,
      fallback: (
        <Failed
          onFail={() => {
            if (focus.current?.[1] === index) refocus.current = focus.current;
            setFailed((current) => new Map(current).set(name, as));
          }}
        />
      ),
    };
    // Enter in a text box applies now, and keeps a form around the dashboard from being
    // submitted. Not on a button (a stepper or a picker's trigger), not in an open popup, and
    // not for a key press React hands over from a portaled popup.
    const listeners = {
      onFocus: (event: FocusEvent) => {
        focus.current = [event.currentTarget.parentElement!, index];
      },
      onCompositionStart: () => {
        composing.current = true;
      },
      onCompositionEnd: () => {
        composing.current = false;
        if (draft) change(draft.parts);
      },
      onKeyDown: (event: KeyboardEvent) => {
        const target = event.target as HTMLInputElement;
        if (
          event.key === 'Enter' &&
          variable.type !== 'select' &&
          target.tagName === 'INPUT' &&
          !NOT_TEXT.test(target.type) &&
          event.currentTarget.contains(target) &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing &&
          !composing.current &&
          target.getAttribute('aria-expanded') !== 'true'
        ) {
          event.preventDefault();
          flush(name, false);
        }
      },
    };

    if (variable.type === 'dateRange') {
      const range = typeof value === 'object' ? value : undefined;
      const parts = draft?.parts ?? [range?.from ?? '', range?.to ?? ''];
      // Focus moving to the other end hasn't left the range. A popup the component portals
      // elsewhere is not checked here: its own `onBlur` decides when focus has left.
      const end = (end: 0 | 1) => (
        <Host
          {...common}
          field={{
            key: `${name}.${end ? 'to' : 'from'}`,
            label: (end ? labels.filterDateTo : labels.filterDateFrom)(label),
            kind: 'text',
            format: 'date',
            required,
          }}
          value={parts[end] ?? ''}
          onChange={(raw) => {
            if (isDev && raw && !DATE.test(raw)) {
              warnOnce(
                map,
                name,
                `tileloom: the date component for "${name}" called onChange with "${raw}", but a date range filter takes dates as YYYY-MM-DD, or '' for none. The filter shows an error until both dates are valid.`,
              );
            }
            change(end ? [parts[0] ?? '', raw] : [raw, parts[1] ?? '']);
          }}
          onBlur={() =>
            setTimeout(() =>
              flush(name, !document.getElementById(groupId)?.contains(document.activeElement)),
            )
          }
        />
      );
      // Each end's label is for screen readers, and its error is shown once, under the pair.
      return (
        <div
          key={name}
          {...listeners}
          id={groupId}
          role="group"
          aria-labelledby={`${groupId}l`}
          className="tl:flex tl:w-80 tl:max-w-full tl:min-w-0 tl:flex-col tl:gap-1.5 tl:text-sm"
        >
          <span id={`${groupId}l`} title={label} className="tl:truncate tl:font-medium">
            {label}
          </span>
          <div className="tl:flex tl:flex-wrap tl:items-center tl:gap-1.5 tl:[&>div]:min-w-32 tl:[&>div]:flex-1 tl:[&>div>label]:sr-only tl:[&>div>p]:hidden">
            {end(0)}
            <span aria-hidden className="tl:text-muted-foreground">
              {labels.filterDateSeparator}
            </span>
            {end(1)}
          </div>
          {error && <p className="tl:text-xs tl:text-destructive">{error}</p>}
        </div>
      );
    }

    let control;
    if (variable.type === 'select') {
      // The component shows and picks the options' texts; the filter gets the option's value.
      // `null` clears a filter without a default, and is ignored for one with a default.
      const { options } = variable;
      const text = (option: { value: string; label?: string }) => option.label ?? option.value;
      const chosen = options.find((option) => option.value === value);
      control = (
        <Host
          {...common}
          field={{ key: name, label, kind: 'select', choices: options.map(text), required }}
          value={chosen ? text(chosen) : ''}
          onChange={(raw) => {
            if (raw || !required) {
              onCommit(variable, options.find((option) => text(option) === raw)?.value);
            }
          }}
        />
      );
    } else {
      const number = variable.type === 'number';
      control = (
        <Host
          {...common}
          field={
            number
              ? { key: name, label, kind: 'number', integer: false, required }
              : { key: name, label, kind: 'text', required: false }
          }
          value={draft?.parts[0] ?? value?.toString() ?? ''}
          onChange={(raw) => change([raw])}
          onBlur={() => flush(name, true)}
        />
      );
    }
    return (
      <div
        key={name}
        {...listeners}
        className="tl:w-48 tl:max-w-full tl:min-w-0 tl:[&>div>label]:truncate"
      >
        {control}
      </div>
    );
  };

  return variableDefinitions.map((variable, index) => {
    const as = picks[index];
    return Frame && as && failed.get(variable.name) !== as
      ? host(variable, index, as)
      : fields[index];
  });
}

/**
 * Puts the adapter into the filter bar once focus is outside every filter bar, so a field isn't
 * replaced while someone types in it. Its drafts live in the filter bar, so nothing is lost.
 */
export default function load(setHost: (next: () => typeof HostFilters) => void) {
  whenOutside(() => setHost(() => HostFilters));
}
