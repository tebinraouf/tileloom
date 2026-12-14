import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { isVariableValue, type DashboardVariable, type VariableValue } from '@tileloom/core';
import { useDashboardContext } from './dashboard-context';
import type { HostFilters } from './HostFilter';
import type { Labels } from './labels';
import { buttonBase, buttonHover, cn, inputClass } from './lib/utils';
import { sameValue, valueOf, variableValues } from './variable-values';

/** How long a typed filter waits after the last keystroke before it applies. */
export const FILTER_DEBOUNCE_MS = 400;

/** What a field holds that hasn't been applied. A date range has two parts, the others one. */
export interface Draft {
  parts: readonly string[];
  /** The browser couldn't read what was typed into a number input. */
  bad?: boolean;
}

/** A value to apply (`undefined` for none), an error to show, or `null` while there's nothing to say yet. */
type Parsed = { value: VariableValue | undefined } | { error: string } | null;

/** `left` is true once focus has left the field, which is when a half-filled date range is an error. */
function parse(variable: DashboardVariable, draft: Draft, labels: Labels, left: boolean): Parsed {
  const [first = '', second = ''] = draft.parts;
  // A variable with a default always has a value, so its field can't be left empty.
  const required = variable.default !== undefined;
  if (variable.type === 'number') {
    if (!draft.bad && first.trim() === '') {
      return required ? { error: labels.fieldRequired } : { value: undefined };
    }
    const value = Number(first);
    return !draft.bad && Number.isFinite(value) ? { value } : { error: labels.notANumber };
  }
  if (variable.type === 'dateRange') {
    const isDate = (date: string) => isVariableValue(variable, { from: date, to: date });
    if (!first && !second) {
      if (!required) return { value: undefined };
      return left ? { error: labels.fieldRequired } : null;
    }
    const value = { from: first, to: second };
    if (isVariableValue(variable, value)) return { value };
    if (isDate(first) && isDate(second)) return { error: labels.filterDateOrder };
    return left ? { error: labels.filterDateIncomplete } : null;
  }
  // Text is applied exactly as typed, and '' is a value.
  return { value: first };
}

/** True when a draft would apply as the value the variable already has. */
function settled(
  variable: DashboardVariable,
  draft: Draft,
  labels: Labels,
  value: VariableValue | undefined,
): boolean {
  const parsed = parse(variable, draft, labels, true);
  return parsed !== null && 'value' in parsed && sameValue(parsed.value, value);
}

function without<T>(map: ReadonlyMap<string, T>, name: string): ReadonlyMap<string, T> {
  if (!map.has(name)) return map;
  const next = new Map(map);
  next.delete(name);
  return next;
}

/**
 * What `edit` reads from an input event. The host-input adapter passes a stand-in with the same
 * shape, since a host component's `onChange` gets a value and not an event (decision 191).
 */
export interface EditEvent {
  currentTarget: { validity: { badInput?: boolean } };
  nativeEvent: Event | { isComposing: boolean };
}

const NO_DRAFTS: ReadonlyMap<string, Draft> = new Map();
const NO_ERRORS: ReadonlyMap<string, string> = new Map();

interface FilterBarProps {
  /** Applies a value, or no value for `undefined`. Does nothing when it's the current one. */
  onCommit: (variable: DashboardVariable, value: VariableValue | undefined) => void;
  /** Puts every variable back to its declared default. */
  onReset: () => void;
  /** Speaks through the dashboard's live region. An empty string clears it. */
  announce: (message: string) => void;
}

/**
 * One control per dashboard variable, above the grid. Typed input is applied after a pause, on
 * Enter and on blur; a select is applied at once. A draft that doesn't fit its variable stays
 * in the field with an error while widgets keep the last value that did.
 */
export function FilterBar({ onCommit, onReset, announce }: FilterBarProps) {
  const {
    variableDefinitions = [],
    variables,
    labels,
    inputComponents: map,
  } = useDashboardContext();
  const values = variables as Readonly<Record<string, VariableValue>>;
  const id = useId();
  const [drafts, setDrafts] = useState(NO_DRAFTS);
  const [errors, setErrors] = useState(NO_ERRORS);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // The host's input components draw the fields once their adapter has arrived, after the first
  // render and never on the server (decision 191). If the download fails, the fields stay built-in.
  const [Host, setHost] = useState<typeof HostFilters>();
  useEffect(() => {
    if (map)
      void import('./HostFilter').then(
        (module) => module.default(setHost),
        () => {},
      );
  }, [map]);

  // When a value changes for a reason other than its own field (Reset, or a new dashboard that
  // no longer accepts it), the field shows the new value and drops its draft and error.
  const [seen, setSeen] = useState(values);
  if (seen !== values) {
    setSeen(values);
    for (const variable of variableDefinitions) {
      const { name } = variable;
      const draft = drafts.get(name);
      const value = valueOf(values, name);
      if (
        draft &&
        !sameValue(valueOf(seen, name), value) &&
        !settled(variable, draft, labels, value)
      ) {
        setDrafts((current) => without(current, name));
        setErrors((current) => without(current, name));
      }
    }
  }

  // Timers and event handlers read the newest state and props through this. The adapter for the
  // host's inputs renders from it.
  const now = { variableDefinitions, drafts, errors, labels, onCommit, announce, map };
  const latest = useRef(now);
  useEffect(() => {
    latest.current = now;
  });

  // A pending change is dropped on unmount, so nothing is reported for a dashboard that's gone.
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  const cancel = (name: string) => {
    clearTimeout(timers.current.get(name));
    timers.current.delete(name);
  };

  /** Applies the field's draft, or shows why it can't be applied. */
  const flush = (name: string, left: boolean) => {
    cancel(name);
    const now = latest.current;
    const variable = now.variableDefinitions.find((entry) => entry.name === name);
    const draft = now.drafts.get(name);
    if (!variable || !draft) return;
    const parsed = parse(variable, draft, now.labels, left);
    if (!parsed) return;
    if ('error' in parsed) {
      if (now.errors.get(name) === parsed.error) return;
      setErrors((current) => new Map(current).set(name, parsed.error));
      now.announce(now.labels.filterInvalid(variable.label ?? name, parsed.error));
      return;
    }
    setErrors((current) => without(current, name));
    now.onCommit(variable, parsed.value);
  };

  const schedule = (name: string) => {
    cancel(name);
    timers.current.set(
      name,
      setTimeout(() => flush(name, false), FILTER_DEBOUNCE_MS),
    );
  };

  const edit = (variable: DashboardVariable, parts: readonly string[], event: EditEvent) => {
    const { name } = variable;
    const draft: Draft = { parts, bad: event.currentTarget.validity.badInput };
    setDrafts((current) => new Map(current).set(name, draft));
    // The error goes as soon as the draft is valid; the value still waits for the pause.
    const parsed = parse(variable, draft, labels, false);
    if (parsed && 'value' in parsed) setErrors((current) => without(current, name));
    // Cleared so that applying the same filter twice is announced twice.
    announce('');
    // Nothing is applied in the middle of an IME composition; its end schedules the change.
    if ((event.nativeEvent as InputEvent).isComposing) cancel(name);
    else schedule(name);
  };

  const inputProps = (name: string) => ({
    autoComplete: 'off',
    className: inputClass,
    'aria-invalid': errors.has(name) || undefined,
    'aria-describedby': errors.has(name) ? `${id}-${name}-error` : undefined,
    onCompositionEnd: () => schedule(name),
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
      // Applies now, and keeps a form around the dashboard from being submitted.
      event.preventDefault();
      flush(name, false);
    },
  });

  const defaults = variableValues(variableDefinitions);
  const canReset =
    errors.size > 0 ||
    variableDefinitions.some(
      ({ name }) => !sameValue(valueOf(values, name), valueOf(defaults, name)),
    ) ||
    variableDefinitions.some((variable) => {
      const draft = drafts.get(variable.name);
      return draft && !settled(variable, draft, labels, valueOf(values, variable.name));
    });

  const reset = () => {
    if (!canReset) return;
    for (const name of [...timers.current.keys()]) cancel(name);
    setDrafts(NO_DRAFTS);
    setErrors(NO_ERRORS);
    onReset();
  };

  // The host-input adapter (HostFilter.tsx) reuses these elements: a field's frame with its
  // label, control and error as the three children, a date range's row with its two inputs
  // either side of the separator, and the `value` each control shows. Keep that shape, which
  // HostFilter.shape.test.tsx checks.
  const fields = variableDefinitions.map((variable) => {
    const { name } = variable;
    const label = variable.label ?? name;
    const value = valueOf(values, name);
    const draft = drafts.get(name);
    const error = errors.get(name);
    const fieldId = `${id}-${name}`;
    const fieldClass = cn(
      'tl:flex tl:max-w-full tl:min-w-0 tl:flex-col tl:gap-1.5 tl:text-sm',
      variable.type === 'dateRange' ? 'tl:w-80' : 'tl:w-48',
    );
    const message = error && (
      <p id={`${fieldId}-error`} className="tl:text-xs tl:text-destructive">
        {error}
      </p>
    );

    if (variable.type === 'dateRange') {
      const range = typeof value === 'object' ? value : undefined;
      const parts = draft?.parts ?? [range?.from ?? '', range?.to ?? ''];
      const end = (index: 0 | 1) => (
        <input
          {...inputProps(name)}
          type="date"
          aria-label={(index ? labels.filterDateTo : labels.filterDateFrom)(label)}
          value={parts[index] ?? ''}
          onChange={(event) =>
            edit(
              variable,
              index
                ? [parts[0] ?? '', event.currentTarget.value]
                : [event.currentTarget.value, parts[1] ?? ''],
              event,
            )
          }
          className={cn(inputClass, 'tl:min-w-32 tl:flex-1')}
        />
      );
      return (
        <div
          key={name}
          role="group"
          aria-labelledby={`${fieldId}-label`}
          // Focus moving between the two inputs hasn't left the field.
          onBlur={(event) => flush(name, !event.currentTarget.contains(event.relatedTarget))}
          className={fieldClass}
        >
          <span id={`${fieldId}-label`} title={label} className="tl:truncate tl:font-medium">
            {label}
          </span>
          <div className="tl:flex tl:flex-wrap tl:items-center tl:gap-1.5">
            {end(0)}
            <span aria-hidden className="tl:text-muted-foreground">
              {labels.filterDateSeparator}
            </span>
            {end(1)}
          </div>
          {message}
        </div>
      );
    }

    let control;
    if (variable.type === 'select') {
      control = (
        <select
          id={fieldId}
          autoComplete="off"
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onCommit(variable, event.currentTarget.value || undefined)}
          className={inputClass}
        >
          {variable.default === undefined && <option value="">{labels.filterChoose}</option>}
          {variable.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label ?? option.value}
            </option>
          ))}
        </select>
      );
    } else {
      const number = variable.type === 'number';
      control = (
        <input
          {...inputProps(name)}
          id={fieldId}
          type={number ? 'number' : 'text'}
          step={number ? 'any' : undefined}
          inputMode={number ? 'decimal' : undefined}
          aria-required={(number && variable.default !== undefined) || undefined}
          value={draft?.parts[0] ?? value?.toString() ?? ''}
          onChange={(event) => edit(variable, [event.currentTarget.value], event)}
          // React skips onChange when a number input goes from unreadable text to empty,
          // because its value is '' both times. onInput hears every edit.
          onInput={
            number ? (event) => edit(variable, [event.currentTarget.value], event) : undefined
          }
          onBlur={() => flush(name, true)}
        />
      );
    }
    return (
      <div key={name} className={fieldClass}>
        <label htmlFor={fieldId} title={label} className="tl:truncate tl:font-medium">
          {label}
        </label>
        {control}
        {message}
      </div>
    );
  });

  return (
    <div
      role="group"
      aria-label={labels.filters}
      // One column in a dashboard narrower than the grid's `xs` breakpoint: see `.tl-filters`.
      className="tl-filters tl:flex tl:flex-wrap tl:items-start tl:gap-x-3 tl:gap-y-2"
    >
      {/* The map can be taken away after the adapter has arrived: then the fields are built-in. */}
      {Host && map ? <Host {...{ now, fields, edit, flush }} /> : fields}
      <button
        type="button"
        // Not `disabled`: the button keeps focus after it's pressed.
        aria-disabled={!canReset}
        onClick={reset}
        className={cn(
          buttonBase,
          'tl-reset tl:border tl:border-border tl:px-3 tl:py-1.5 tl:aria-disabled:cursor-default tl:aria-disabled:opacity-50',
          canReset ? buttonHover : 'tl:hover:bg-transparent tl:hover:text-inherit',
        )}
      >
        {labels.resetFilters}
      </button>
    </div>
  );
}
