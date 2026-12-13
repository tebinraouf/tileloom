import {
  cloneElement,
  useEffect,
  useId,
  useState,
  type KeyboardEvent,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import type { DashboardVariable, VariableValue } from '@tileloom/core';
import type { Draft, EditEvent } from './FilterBar';
import type { InputComponent, InputComponents } from './input-components';
import type { Labels } from './labels';
import type HostFieldComponent from './wizard/HostField';

// The filter bar's adapter for the host's input components (decision 191). Like HostField.tsx,
// this file imports no tileloom code, only types. The bundler puts code that more than one built
// file needs into a `chunk-*` file. If `index.js` reaches that file, it is part of the initial
// load that every dashboard downloads (decision 168). If only lazy files reach it, only the
// dashboards that load one of them download it, and the "shared lazy chunks" entry counts it.
// Every dashboard with `inputComponents` and a filter bar downloads `HostFilter-*.js`, so a chunk
// shared with another lazy file would add a download to view-only dashboards too. Either way an
// import moves code between chunks and changes their budgets (decision 158). So `isDev` and the
// value lookup are repeated, class names are plain strings, and HostField arrives through
// `import()`. The file is measured as built, not minified, so its shape is
// chosen for bytes: each host field reuses the built-in field's frame, label and error (with
// `cloneElement`) and reads the value its built-in control shows, one handler serves each pair
// of composition events, and one element serves text, number and dropdown.
declare const process: { env: Record<string, string | undefined> };
const isDev: boolean = (() => {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
})();

// The element an IME composition is under way in, when nothing is applied; its end schedules the
// change. There is one composition at a time on a page, so one variable serves every filter bar.
// It only counts while that element has focus: a control that unmounts or throws mid-composition
// never sends the end, and must not leave Enter and the pause switched off.
let composing: unknown;

// Set once the frame has arrived, so a filter bar mounted later starts with it.
let HostField: typeof HostFieldComponent | undefined;

// The filters a developer message was shown for, per `inputComponents` object. A filter has at
// most one kind of message: one is for dropdowns, the other for date ranges.
const shown = new WeakMap<object, Set<string>>();
function warnOnce(map: object, name: string, message: string) {
  const names = shown.get(map) ?? new Set();
  if (!names.has(name)) console.error('tileloom: the ' + message);
  shown.set(map, names.add(name));
}

/**
 * Runs `then` once focus is outside every filter bar, so no field is replaced while in use. It
 * looks again every quarter second until then, which costs fewer bytes than following focus.
 * Setting `stop.off` ends the wait without running `then`.
 */
const whenOutside = (then: () => void, stop: { off?: boolean } = {}): unknown =>
  stop.off ||
  (document.activeElement?.closest('.tl-filters')
    ? setTimeout(whenOutside, 250, then, stop)
    : then());

/** What the filter bar renders from. Timers and handlers read the newest copy of it. */
export interface FilterBarState {
  variableDefinitions: readonly DashboardVariable[];
  drafts: ReadonlyMap<string, Draft>;
  errors: ReadonlyMap<string, string>;
  labels: Labels;
  onCommit: (variable: DashboardVariable, value: VariableValue | undefined) => void;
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
function Failed({ onFail }: { onFail: (focused: boolean) => void }) {
  // While this renders, the control that threw is still on the page, with focus if it had it.
  const [had] = useState(() => document.activeElement);
  useEffect(() => onFail(!had?.isConnected));
  return null;
}

/** A built-in field: a frame whose children are its label, its control and its error. */
type Built = ReactElement<
  HTMLAttributes<HTMLElement> & { children: [Built, Built, Built]; value: string }
>;

const NOT_TEXT = /^(button|submit|reset|checkbox|radio)$/;

/**
 * The filter bar's fields, each drawn by the host's component when the map has one for its type,
 * else the built-in field. Returned without a wrapper, so the fields stay direct children of
 * `.tl-filters` for its narrow layout. tileloom keeps the label, error, draft, debounce,
 * validation and announcements; the component draws the control only.
 */
export function HostFilters({ now, fields, edit, flush }: HostFiltersProps) {
  const { variableDefinitions, labels, onCommit } = now;
  const map = now.map!;
  const id = useId();
  const [Frame, setFrame] = useState(() => HostField);
  // The component that threw, by filter. That filter shows its built-in field until another
  // component is passed.
  const [failed, setFailed] = useState<ReadonlyMap<string, unknown>>(new Map());
  // The filter bar and the index of a field whose control had focus when its component threw.
  const [refocus, setRefocus] = useState<[Element | null | undefined, number]>();

  /**
   * The host's component for a filter, or `undefined` for the built-in field. Own keys only, and
   * a value that is neither a function nor an object counts as absent (decision 154). A date
   * range uses `date` for each end and never `text`. A dropdown whose options can't be told
   * apart by their text, or with a blank text, keeps the built-in one, since the host's
   * component is given the texts.
   */
  const picks = variableDefinitions.map((variable) => {
    const key = variable.type === 'dateRange' ? 'date' : variable.type;
    const as = Object.hasOwn(map, key) ? map[key] : undefined;
    if (Object(as) !== as) return;
    if (variable.type === 'select') {
      const texts = variable.options.map((option) => option.label ?? option.value);
      const twin = texts.find((text, index) => texts.indexOf(text) !== index);
      if (isDev && twin !== undefined) {
        warnOnce(
          map,
          variable.name,
          `"${variable.name}" filter has two options that show the same text ("${twin}"), so it keeps the built-in dropdown.`,
        );
      }
      if (twin !== undefined || texts.some((text) => !text.trim())) return;
    }
    return as;
  });
  const wanted = picks.some(Boolean);

  // The frame is only downloaded when some filter has a component. Unmounting stops the wait.
  useEffect(() => {
    if (Frame || !wanted) return;
    const stop: { off?: boolean } = {};
    void import('./wizard/HostField').then(
      (module) => whenOutside(() => setFrame(() => (HostField = module.default)), stop),
      () => {},
    );
    return () => {
      stop.off = true;
    };
  }, [Frame, wanted, map]);

  useEffect(() => {
    const [bar, index] = refocus ?? [];
    bar?.children[index!]?.querySelector<HTMLElement>('input, select')?.focus();
  }, [refocus]);

  const host = (variable: DashboardVariable, index: number, as: InputComponent, built: Built) => {
    const Host = Frame!;
    const { name, type } = variable;
    const label = variable.label ?? name;
    const draft = now.drafts.get(name);
    const error = now.errors.get(name);
    // A variable with a default always has a value, so its field can't be left empty.
    const required = variable.default !== undefined;
    const groupId = id + index;
    // Hands `edit` a stand-in for the input event it reads (decision 191).
    const change = (parts: readonly string[]) =>
      edit(variable, parts, {
        currentTarget: { validity: {} },
        nativeEvent: { isComposing: composing === document.activeElement },
      });
    const common = {
      as,
      map,
      error,
      fallback: (
        <Failed
          onFail={(focused) => {
            if (focused) setRefocus([document.getElementById(groupId)?.parentElement, index]);
            setFailed((current) => new Map(current).set(name, as));
          }}
        />
      ),
    };
    const compose = (event: SyntheticEvent) => {
      composing = event.type === 'compositionstart' && event.target;
      if (!composing && draft) change(draft.parts);
    };
    // Enter in a text box applies now, and keeps a form around the dashboard from being
    // submitted. Not on a button (a stepper or a picker's trigger), not in an open popup, and
    // not for a key press React hands over from a portaled popup.
    const listeners = {
      id: groupId,
      onCompositionStart: compose,
      onCompositionEnd: compose,
      onKeyDown: (event: KeyboardEvent) => {
        const target = event.target as HTMLInputElement;
        if (
          event.key === 'Enter' &&
          type !== 'select' &&
          target.tagName === 'INPUT' &&
          !NOT_TEXT.test(target.type) &&
          event.currentTarget.contains(target) &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing &&
          composing !== target &&
          target.getAttribute('aria-expanded') !== 'true'
        ) {
          event.preventDefault();
          flush(name, false);
        }
      },
    };

    if (type === 'dateRange') {
      const [title, row, message] = built.props.children;
      // What the built-in inputs show: the draft, or else the applied dates.
      const parts = [0, 2].map((at) => row.props.children[at]!.props.value);
      // Focus moving to the other end hasn't left the range. A popup the component portals
      // elsewhere is not checked here: its own `onBlur` decides when focus has left.
      const end = (end: 0 | 1) => (
        <Host
          {...common}
          field={{
            key: name + (end ? '.to' : '.from'),
            label: (end ? labels.filterDateTo : labels.filterDateFrom)(label),
            kind: 'text',
            format: 'date',
            required,
          }}
          value={parts[end]!}
          onChange={(raw) => {
            if (isDev && raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
              warnOnce(
                map,
                name,
                `date component for "${name}" called onChange with "${raw}", but a date range filter takes dates as YYYY-MM-DD, or '' for none. The filter shows an error until both dates are valid.`,
              );
            }
            const next = [...parts];
            next[end] = raw;
            change(next);
          }}
          onBlur={() =>
            setTimeout(() =>
              flush(name, !document.getElementById(groupId)?.contains(document.activeElement)),
            )
          }
        />
      );
      // The built-in field keeps its label and error; the error is shown once, under the pair.
      // Each end's own label is for screen readers. The built-in `onBlur` is replaced: the
      // component's `onBlur` above decides when focus has left the range.
      return cloneElement(
        built,
        { ...listeners, onBlur: undefined },
        title,
        cloneElement(
          row,
          {
            className:
              row.props.className +
              ' tl:[&>div]:min-w-32 tl:[&>div]:flex-1 tl:[&>div>label]:sr-only tl:[&>div>p]:hidden',
          },
          end(0),
          row.props.children[1],
          end(1),
        ),
        message,
      );
    }

    // What the built-in control shows: the draft, or else the applied value; '' for none.
    const { value } = built.props.children[1].props;
    // A dropdown's component shows and picks the options' texts; the filter gets the option's
    // value. `null` clears a filter without a default, and is ignored for one with a default.
    const options = type === 'select' ? variable.options : [];
    const texts = options.map((option) => option.label ?? option.value);
    // The built-in field's frame, with the host's frame in place of its label, control and error.
    return cloneElement(
      built,
      { ...listeners, className: built.props.className + ' tl:[&>div>label]:truncate' },
      <Host
        {...common}
        field={
          type === 'select'
            ? { key: name, label, kind: type, choices: texts, required }
            : type === 'number'
              ? { key: name, label, kind: type, integer: false, required }
              : { key: name, label, kind: 'text', required: false }
        }
        value={
          type === 'select'
            ? (texts[options.findIndex((option) => option.value === value)] ?? '')
            : value
        }
        onChange={(raw) => {
          if (type !== 'select') change([raw]);
          else if (raw || !required) onCommit(variable, options[texts.indexOf(raw)]?.value);
        }}
        onBlur={() => flush(name, true)}
      />,
    );
  };

  return variableDefinitions.map((variable, index) => {
    const as = picks[index];
    return Frame && as && failed.get(variable.name) !== as
      ? host(variable, index, as, fields[index] as Built)
      : fields[index];
  });
}

/**
 * Puts the adapter into the filter bar once focus is outside every filter bar, so a field isn't
 * replaced while someone types in it. Its drafts live in the filter bar, so nothing is lost. The
 * wait ends by itself once the bar is gone, since focus can no longer be inside it.
 */
export default function load(setHost: (next: () => typeof HostFilters) => void) {
  whenOutside(() => setHost(() => HostFilters));
}
