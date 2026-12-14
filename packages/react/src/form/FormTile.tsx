import {
  lazy,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from 'react';
import { useForm } from '@tanstack/react-form';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { isContextBinding, isVariableBinding, resolveParams, type Params } from '@tileloom/core';
import { runAction, type AnyAction } from '@tileloom/core/actions';
import { describeFields } from '@tileloom/core/forms';
import { AlertTriangle, Check, Link2, Loader2 } from 'lucide-react';
import { useDashboardContext } from '../dashboard-context';
import { isDev } from '../dev';
import { Message } from '../Message';
import type { FormOptions } from '../form-widget';
import type { InputComponents } from '../input-components';
import { buttonClass, cn } from '../lib/utils';
import { sourceKey } from '../query-keys';
import type { WidgetProps } from '../widget-type';
import { FieldInput } from '../wizard/FieldInput';
import type HostFieldComponent from '../wizard/HostField';
import { checkValue, collect, initialValue } from '../wizard/form-values';

/** What the last run left on screen, until the viewer changes a field or submits again. */
interface Result {
  done?: boolean;
  /** Shown above the button. */
  messages?: string[];
  /** One message per visible field, by key. */
  errors?: Record<string, string>;
  retry?: boolean;
}

/** Refetches the queries on screen that read one of these data sources, whatever their params. */
function invalidateDataSources(client: QueryClient, ids: readonly string[]): void {
  for (const id of ids) void client.invalidateQueries({ queryKey: sourceKey(id) });
}

type Focus = () => HTMLElement | null | undefined;

// Loaded only when a field uses one of the host's `inputComponents` (decision 158). If the
// download fails, the fields show the built-in input.
const HostField = lazy(() =>
  import('../wizard/HostField').catch((): { default: typeof HostFieldComponent } => ({
    default: (props) => props.fallback,
  })),
);

const NO_INPUTS: InputComponents = {};

/** One field: the host's component for its format or type when there is one, else the built-in. */
function Field({ busy, ...props }: ComponentProps<typeof FieldInput> & { busy?: boolean }) {
  const { inputComponents: map = NO_INPUTS, editing } = useDashboardContext();
  const builtIn = <FieldInput {...props} />;
  for (const key of [props.field.format, props.field.kind]) {
    const as = key && Object.hasOwn(map, key) ? map[key] : undefined;
    if (typeof as === 'function' || (as && typeof as === 'object')) {
      return (
        <HostField
          {...props}
          as={as}
          map={map}
          fallback={builtIn}
          disabled={editing}
          readOnly={props.readOnly || busy}
        />
      );
    }
  }
  return builtIn;
}

const FOCUSABLE =
  'input, select, textarea, button, [tabindex]:not([tabindex="-1"]), [contenteditable]';

const STACK = 'tl:flex tl:flex-col tl:gap-3';
const ROW = 'tl:flex tl:flex-wrap tl:items-center tl:gap-2';
const OUTLINED = cn(buttonClass, 'tl:border tl:border-border tl:px-3 tl:py-1.5');
const PRIMARY = cn(
  buttonClass,
  'tl:bg-primary tl:px-3 tl:py-1.5 tl:text-primary-foreground tl:hover:bg-primary tl:hover:text-primary-foreground tl:hover:opacity-90',
);

/** The form tile's component: looks the action up, then shows its form. */
export default function FormTile({ options }: WidgetProps<FormOptions>) {
  const { actions, labels } = useDashboardContext();
  const action = actions.get(options.action);
  if (!action) {
    return (
      <Message tone="error" icon={<AlertTriangle aria-hidden size={18} />}>
        {labels.unknownAction(options.action)}
      </Message>
    );
  }
  return <ActionForm key={action.id} action={action} inputs={options.inputs} />;
}

function ActionForm({ action, inputs = {} }: { action: AnyAction; inputs?: Params }) {
  const { context, variables, variableDefinitions, labels, editing, announce } =
    useDashboardContext();
  const client = useQueryClient();
  const questionId = useId();
  const { fields, unsupported } = useMemo(() => describeFields(action.inputSchema), [action]);
  const form = useForm({ defaultValues: { values: fields.map(initialValue) } });
  const [phase, setPhase] = useState<'idle' | 'confirm' | 'running'>('idle');
  const [result, setResult] = useState<Result | null>(null);
  const [, render] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** What had focus when the confirm panel opened. */
  const origin = useRef<Element | null>(null);
  const focusNext = useRef<Focus | null>(null);
  const running = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const editingNow = useRef(editing);

  useLayoutEffect(() => {
    editingNow.current = editing;
  });
  // Only unmounting aborts a run. The write may already have happened by then.
  useEffect(() => {
    const controller = new AbortController();
    abort.current = controller;
    return () => controller.abort();
  }, []);
  // Starting to edit mid-run takes "Working…" out of the live region; the run's end says nothing.
  useEffect(() => {
    if (editing && running.current) announce('');
  }, [editing, announce]);
  // Focus moves after the render that shows its target.
  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    target?.()?.focus();
  });
  const focusSoon = (target: Focus) => {
    focusNext.current = target;
    render((count) => count + 1);
  };
  const firstInvalid: Focus = () => {
    const found = root.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"], [data-tl-invalid]',
    );
    // A host component's field is marked on its frame, with the id its control was given.
    const id = found?.dataset.tlInvalid;
    if (!found || !id) return found;
    const control = document.getElementById(id);
    return control?.matches(FOCUSABLE)
      ? control
      : (found.querySelector<HTMLElement>(FOCUSABLE) ?? control);
  };

  // Starting to edit closes the question and clears the last result.
  if (editing && phase === 'confirm') setPhase('idle');
  if (editing && result) setResult(null);

  // Only the action's own keys are read from the saved inputs. Anything else is ignored.
  const keys = new Set([...fields.map((field) => field.key), ...unsupported]);
  const bound = Object.fromEntries(Object.entries(inputs).filter(([key]) => keys.has(key)));
  const locked = (key: string) => Object.hasOwn(bound, key);
  const resolved = resolveParams(bound, context, variables);
  const labelOf = (name: string) =>
    variableDefinitions?.find((variable) => variable.name === name)?.label ?? name;

  const run = async () => {
    if (running.current || editing || !resolved.ok) return;
    running.current = true;
    setResult(null);
    setPhase('running');
    announce(labels.formWorking);
    const raw = form.state.values.values;
    const typed = fields.flatMap((field, i) =>
      locked(field.key) ? [] : [{ field, raw: raw[i] ?? '' }],
    );
    // Bound values go last, so nothing a viewer typed can replace one.
    const input = Object.fromEntries([
      ...Object.entries(
        collect(
          typed.map((entry) => entry.field),
          typed.map((entry) => entry.raw),
        ),
      ),
      ...Object.entries(resolved.params),
    ]);
    const outcome = await runAction({ action, input, context, signal: abort.current?.signal });
    running.current = false;
    if (outcome.status === 'success') invalidateDataSources(client, outcome.invalidates);
    setPhase('idle');
    // A run that ends after the tile is gone, or while editing, shows nothing.
    if (outcome.status === 'aborted' || abort.current?.signal.aborted) return;
    if (editingNow.current) {
      // The write happened, so the form starts empty when editing ends. Nothing is shown or said.
      if (outcome.status === 'success') form.reset();
      return;
    }
    if (outcome.status === 'success') {
      form.reset();
      setResult({ done: true });
      announce(labels.actionSucceeded(action.name));
    } else if (outcome.status === 'error') {
      // Whatever was thrown may hold server detail, so viewers never see it.
      if (isDev) console.error(outcome.error);
      setResult({ messages: [labels.actionFailed], retry: true });
      announce(labels.actionFailed);
    } else {
      // invalid or rejected: one shape, shown the same way.
      const entries = Object.entries(outcome.fieldErrors).map(
        ([key, messages]) => [key, [...new Set(messages)].join(' ')] as const,
      );
      const shown = (key: string) => fields.some((field) => field.key === key);
      const errors = Object.fromEntries(entries.filter(([key]) => shown(key)));
      const messages = [
        ...new Set([
          ...outcome.formErrors,
          ...entries.filter(([key]) => !shown(key)).map(([key, text]) => `${key}: ${text}`),
        ]),
      ];
      const count = Object.keys(errors).length;
      if (!count && !messages.length) messages.push(labels.actionFailed);
      setResult({ messages, errors });
      announce([...messages, ...(count ? [labels.formFixFields(count)] : [])].join(' '));
      if (count) focusSoon(firstInvalid);
    }
  };

  const submit = () => {
    if (editing || phase !== 'idle' || running.current) return;
    setResult(null);
    const raw = form.state.values.values;
    const invalid = fields.filter(
      (field, i) => !locked(field.key) && checkValue(field, raw[i] ?? '', labels),
    );
    if (invalid.length > 0) {
      fields.forEach((_, i) => void form.validateField(`values[${i}]`, 'submit'));
      announce(labels.formFixFields(invalid.length));
      focusSoon(firstInvalid);
    } else if (action.confirm) {
      origin.current = document.activeElement;
      setPhase('confirm');
      // The panel takes focus, not a button, so a held Enter can't confirm.
      focusSoon(() => panel.current);
    } else void run();
  };

  const cancel = () => {
    setPhase('idle');
    focusSoon(() =>
      origin.current instanceof HTMLElement && origin.current.isConnected
        ? origin.current
        : button.current,
    );
  };

  const runFromButton = () => {
    focusSoon(() => button.current);
    void run();
  };

  if (!resolved.ok) {
    return (
      <Message icon={<Link2 aria-hidden size={18} />}>
        {labels.waitingForContext([
          ...new Set([...resolved.missing, ...resolved.missingVariables.map(labelOf)]),
        ])}
      </Message>
    );
  }

  const body = (
    <>
      {action.description && <p className="tl:text-muted-foreground">{action.description}</p>}
      {fields.map((field, i) => {
        const { key } = field;
        const errors = result?.errors;
        const refused = errors && Object.hasOwn(errors, key) ? errors[key] : undefined;
        if (locked(key)) {
          const value = resolved.params[key];
          const binding = bound[key];
          const from = isContextBinding(binding)
            ? labels.formFromContext
            : isVariableBinding(binding)
              ? labels.formFromFilter(labelOf(binding.$var.split('.')[0]!))
              : '';
          return (
            <Field
              key={key}
              readOnly
              field={{
                key,
                label: field.label,
                kind: 'text',
                required: false,
                description: [field.description, from].filter(Boolean).join(' '),
              }}
              value={
                typeof value === 'boolean'
                  ? value
                    ? labels.formYes
                    : labels.formNo
                  : typeof value === 'string' || typeof value === 'number'
                    ? String(value)
                    : ''
              }
              error={refused}
              onChange={() => {}}
            />
          );
        }
        const check = ({ value }: { value: string }) => checkValue(field, value, labels);
        return (
          <form.Field
            key={key}
            name={`values[${i}]`}
            validators={{ onBlur: check, onSubmit: check }}
          >
            {(api) => (
              <Field
                busy={phase !== 'idle'}
                field={
                  field.required || field.kind === 'boolean'
                    ? field
                    : { ...field, label: labels.formOptional(field.label) }
                }
                value={api.state.value ?? ''}
                error={(api.state.meta.errors[0] as string | undefined) ?? refused}
                onChange={(value) => {
                  // Nothing changes while the question is open or the action runs.
                  if (phase !== 'idle') return;
                  setResult(null);
                  api.handleChange(value);
                  if (api.state.meta.errors.length) api.validate('blur');
                }}
                onBlur={api.handleBlur}
              />
            )}
          </form.Field>
        );
      })}
      {result?.messages?.length ? (
        <div className="tl:flex tl:gap-2">
          <AlertTriangle
            aria-hidden
            size={16}
            className="tl:mt-0.5 tl:shrink-0 tl:text-destructive"
          />
          <div className="tl:flex tl:flex-col tl:items-start tl:gap-1.5">
            {result.messages.map((message) => (
              <p key={message} className="tl:m-0">
                {message}
              </p>
            ))}
            {result.retry && (
              <button type="button" onClick={runFromButton} className={OUTLINED}>
                {labels.retry}
              </button>
            )}
          </div>
        </div>
      ) : null}
      {editing && <p className="tl:text-xs tl:text-muted-foreground">{labels.formEditing}</p>}
      {phase === 'confirm' ? (
        <div
          ref={panel}
          role="group"
          aria-labelledby={questionId}
          tabIndex={-1}
          className={cn(
            ROW,
            'tl:rounded-md tl:outline-none tl:focus-visible:ring-2 tl:focus-visible:ring-ring',
          )}
        >
          <p id={questionId}>
            {typeof action.confirm === 'string'
              ? action.confirm
              : labels.confirmAction(action.name)}
          </p>
          <button type="button" onClick={cancel} className={OUTLINED}>
            {labels.cancel}
          </button>
          <button type="button" onClick={runFromButton} className={PRIMARY}>
            {labels.confirm}
          </button>
        </div>
      ) : (
        <div className={ROW}>
          <button
            ref={button}
            type="button"
            aria-disabled={phase === 'running' || undefined}
            onClick={submit}
            className={PRIMARY}
          >
            {phase === 'running' && <Loader2 aria-hidden size={14} className="tl:animate-spin" />}
            {action.name}
          </button>
          {result?.done && (
            <span className="tl:inline-flex tl:items-center tl:gap-1">
              <Check aria-hidden size={14} />
              {labels.actionDone}
            </span>
          )}
        </div>
      )}
    </>
  );

  return (
    <div
      ref={root}
      role="group"
      aria-label={action.name}
      aria-busy={phase === 'running' || undefined}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && phase === 'confirm') cancel();
        else if (
          event.key === 'Enter' &&
          event.target instanceof HTMLInputElement &&
          !event.nativeEvent.isComposing &&
          // A host component's control may use Enter itself, or sit in a popup outside the tile
          // (React hands the tile its key presses all the same).
          !event.defaultPrevented &&
          event.currentTarget.contains(event.target) &&
          event.target.getAttribute('aria-expanded') !== 'true'
        ) {
          // Also keeps a form the host wrapped around the dashboard from submitting.
          event.preventDefault();
          submit();
        }
      }}
      className={cn(STACK, 'tl:text-sm')}
    >
      {editing ? (
        <fieldset disabled className={cn(STACK, 'tl:m-0 tl:min-w-0 tl:border-0 tl:p-0')}>
          {body}
        </fieldset>
      ) : (
        body
      )}
    </div>
  );
}
