import { useEffect, useId, useMemo, useRef, useState, type ComponentProps } from 'react';
import { useForm, useSelector } from '@tanstack/react-form';
import * as z4 from 'zod/v4/core';
import {
  bind,
  bindVariable,
  isContextBinding,
  isVariableBinding,
  paramsSchema,
  type AnyDataSource,
  type JsonValue,
  type Params,
  type WidgetInstance,
  type WidgetQuery,
  type WidgetSize,
} from '@tileloom/core';
import {
  bindableKeys,
  bindableVariables,
  describeFields,
  type FormField,
} from '@tileloom/core/forms';
import type { ActionRegistry } from '@tileloom/core/actions';
import { useDashboardContext } from '../dashboard-context';
import { formWidget } from '../form-widget';
import { buttonClass, cn, inputClass } from '../lib/utils';
import type { InputComponents } from '../input-components';
import type { ReactWidgetType } from '../widget-type';
import { FieldInput } from './FieldInput';
import { checkValue, collect, initialValue } from './form-values';
import type HostFieldComponent from './HostField';
import { ModalDialog } from './ModalDialog';
import { rawValue } from './raw-value';

// The settings dialog rides in the wizard's lazy chunk, so it also loads only when editing.
export { DashboardSettingsDialog } from './DashboardSettingsDialog';

export type NewWidget = Omit<WidgetInstance, 'id'>;

// The frame around a host's input component. It is loaded when the wizard opens with
// `inputComponents` (decision 158), and not with `lazy`: a field that suspended would be missing
// from the open dialog for a moment. A field that renders before it has loaded shows the
// built-in input.
let HostField: typeof HostFieldComponent | undefined;

const NO_INPUTS: InputComponents = {};

/** One field: the host's component for its format or type when there is one, else the built-in. */
function Field(props: ComponentProps<typeof FieldInput>) {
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

interface AddWidgetDialogProps {
  open: boolean;
  /** The widget to change. Without it the wizard adds a new one. */
  widget?: WidgetInstance;
  onClose: () => void;
  /** Gets the finished widget, and the type's default size when it's a new one. */
  onSave: (widget: NewWidget, size?: WidgetSize) => void;
}

/**
 * The widget wizard in a modal dialog. Each opening starts fresh, filled in from `widget` when
 * there is one.
 */
export function AddWidgetDialog({ open, widget, onClose, onSave }: AddWidgetDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  return (
    <ModalDialog dialogRef={ref} open={open} onClose={onClose} labelledBy={headingId}>
      <Wizard
        key={widget?.id}
        headingId={headingId}
        initial={widget}
        onCancel={onClose}
        onSave={(result, size) => {
          ref.current?.close();
          onSave(result, size);
        }}
      />
    </ModalDialog>
  );
}

interface Values {
  type: string;
  title: string;
  /** Chosen data source id per input slot, in slot order. */
  sources: string[];
  /** Raw param values per slot, in the order `describeFields` lists them. */
  params: string[][];
  /**
   * Per param, what it's bound to: `ctx:` and a context key, `var:` and what goes in `$var`, or
   * `''` for a value set in the wizard. The prefix keeps a key and a variable name apart.
   */
  bindings: string[][];
  /** Raw option values, in the order `describeFields` lists them. */
  options: string[];
}

const fieldsOf = (source: AnyDataSource | undefined): FormField[] =>
  describeFields(source?.paramsSchema).fields;

/** True for the form tile, even when the host renamed it or gave it another `type`. */
const isFormType = (type: ReactWidgetType | undefined): boolean =>
  type?.component === formWidget.component;

/**
 * A saved form tile's action id and inputs. The options come from dashboard JSON, so anything
 * that isn't a string or a map of params reads as nothing.
 */
function formOptions(widget: WidgetInstance | undefined): { action: string; inputs: Params } {
  const { action, inputs } = widget?.options ?? {};
  const parsed = paramsSchema.safeParse(inputs);
  return {
    action: typeof action === 'string' ? action : '',
    inputs: parsed.success ? parsed.data : {},
  };
}

const EMPTY: Values = { type: '', title: '', sources: [], params: [], bindings: [], options: [] };

/**
 * The form values for an existing widget. Each slot takes the first query saved for it, when its
 * data source is still registered and returns a shape the slot accepts.
 */
function valuesFrom(
  widget: WidgetInstance,
  type: ReactWidgetType | undefined,
  dataSources: { get: (id: string) => AnyDataSource | undefined },
  actions: ActionRegistry,
): Values {
  if (!type) return EMPTY;
  const slots: { source?: { id: string }; fields: FormField[]; saved: Params }[] = Object.entries(
    type.inputs,
  ).map(([slot, input]) => {
    const query = widget.queries.find((entry) => entry.slot === slot);
    const found = query && dataSources.get(query.dataSourceId);
    const source = found && input.shapes.includes(found.returns) ? found : undefined;
    const saved = (source && query?.params) || {};
    return { source, fields: fieldsOf(source), saved };
  });
  if (isFormType(type)) {
    // A form's one "slot" is its action, and its saved inputs stand in for params.
    const { action, inputs } = formOptions(widget);
    const source = actions.get(action);
    slots.push({
      source,
      fields: describeFields(source?.inputSchema).fields,
      saved: source ? inputs : {},
    });
  }
  const options = widget.options ?? {};
  return {
    type: type.type,
    title: widget.title ?? '',
    sources: slots.map(({ source }) => source?.id ?? ''),
    params: slots.map(({ fields, saved }) =>
      fields.map((field) => rawValue(field, saved[field.key])),
    ),
    bindings: slots.map(({ fields, saved }) =>
      fields.map((field) => {
        const value = saved[field.key];
        if (isContextBinding(value)) return `ctx:${value.$ctx}`;
        return isVariableBinding(value) ? `var:${value.$var}` : '';
      }),
    ),
    options: describeFields(type.optionsSchema).fields.map((field) =>
      rawValue(field, options[field.key]),
    ),
  };
}

function issuesOf(
  schema: z4.$ZodType | undefined,
  value: unknown,
  prefix: string,
  skip: readonly string[] = [],
): string[] {
  if (!schema) return [];
  const result = z4.safeParse(schema, value);
  if (result.success) return [];
  const kept = result.error.issues.filter((issue) => !skip.includes(String(issue.path[0])));
  return kept.map((issue) => {
    const path = issue.path.map(String).join('.');
    return `${prefix}${path ? `${path}: ` : ''}${issue.message}`;
  });
}

function Wizard({
  headingId,
  initial,
  onCancel,
  onSave,
}: {
  headingId: string;
  initial?: WidgetInstance;
  onCancel: () => void;
  onSave: (widget: NewWidget, size?: WidgetSize) => void;
}) {
  const {
    widgetTypes,
    dataSources,
    actions,
    labels,
    contextSchema,
    variableDefinitions = [],
    inputComponents,
  } = useDashboardContext();
  const contextFields = useMemo(() => describeFields(contextSchema).fields, [contextSchema]);
  const [step, setStep] = useState(0);
  const [typeError, setTypeError] = useState(false);
  const [schemaIssues, setSchemaIssues] = useState<string[]>([]);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const form = useForm({
    defaultValues: initial
      ? valuesFrom(initial, widgetTypes.get(initial.type), dataSources, actions)
      : EMPTY,
    onSubmit: ({ value }) => finish(value),
  });
  const typeId = useSelector(form.store, (state) => state.values.type);
  const sourceIds = useSelector(form.store, (state) => state.values.sources);
  const bindingKeys = useSelector(form.store, (state) => state.values.bindings);
  const type: ReactWidgetType | undefined = widgetTypes.get(typeId);
  // A form tile has no data slots: step 2 picks its action, and its only setting is the title.
  const isForm = isFormType(type);
  const slots = useMemo(() => Object.entries(type?.inputs ?? {}), [type]);
  const optionFields = useMemo(
    () => describeFields(isForm ? undefined : type?.optionsSchema),
    [type, isForm],
  );
  const savedForm = useMemo(() => formOptions(initial), [initial]);
  const matching = (shapes: readonly string[]) =>
    dataSources.list().filter((source) => shapes.includes(source.returns));
  /** The saved params of a slot, while the widget type and the slot's data source stay the same. */
  const keptParams = (slot: string, source: AnyDataSource | undefined, ofType = typeId): Params => {
    const saved =
      initial?.type === ofType ? initial.queries.find((query) => query.slot === slot) : undefined;
    return (source && saved?.dataSourceId === source.id && saved.params) || {};
  };
  /** The fields under a step 2 picker: a data source's params, or an action's inputs. */
  const fieldsFor = (id: string, ofForm = isForm): FormField[] =>
    ofForm ? describeFields(actions.get(id)?.inputSchema).fields : fieldsOf(dataSources.get(id));

  // Fields first show on step 2, so the host's inputs have usually loaded by then. Fields
  // already on screen keep the built-in input, as they all do if the download fails.
  useEffect(() => {
    if (!inputComponents || HostField) return;
    void import('./HostField').then(
      (module) => {
        HostField = module.default;
      },
      () => {},
    );
  }, [inputComponents]);

  // Move focus to the new step's heading, so screen readers hear where they are.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    stepHeading.current?.focus();
  }, [step]);

  const chooseType = (id: string) => {
    const next = widgetTypes.get(id);
    if (!next) return;
    setTypeError(false);
    const ofForm = isFormType(next);
    const sources = ofForm
      ? [actions.list()[0]?.id ?? '']
      : Object.values(next.inputs).map((slot) =>
          slot.required === false ? '' : (matching(slot.shapes)[0]?.id ?? ''),
        );
    form.setFieldValue('type', id);
    form.setFieldValue('sources', sources);
    const params = sources.map((source) => fieldsFor(source, ofForm));
    form.setFieldValue(
      'params',
      params.map((fields) => fields.map(initialValue)),
    );
    form.setFieldValue(
      'bindings',
      params.map((fields) => fields.map(() => '')),
    );
    form.setFieldValue('options', describeFields(next.optionsSchema).fields.map(initialValue));
  };

  const chooseSource = (slot: number, sourceId: string) => {
    form.setFieldValue(`sources[${slot}]`, sourceId);
    const params = fieldsFor(sourceId);
    form.setFieldValue(`params[${slot}]`, params.map(initialValue));
    form.setFieldValue(
      `bindings[${slot}]`,
      params.map(() => ''),
    );
  };

  /** Runs the submit validators of the fields on the current step; true when all pass. */
  const validateStep = async (): Promise<boolean> => {
    if (step === 0) {
      setTypeError(!type);
      return Boolean(type);
    }
    const names: string[] = [];
    if (step === 1) {
      // A form's inputs are filled in by viewers or bound, so only its action is checked.
      if (isForm) names.push('sources[0]');
      slots.forEach((_slot, i) => {
        names.push(`sources[${i}]`);
        fieldsFor(sourceIds[i] ?? '').forEach((_, j) => {
          // A bound param gets its value at runtime, so there's nothing to check.
          if (!bindingKeys[i]?.[j]) names.push(`params[${i}][${j}]`);
        });
      });
    }
    const results = await Promise.all(
      names.map((name) => form.validateField(name as `params[${number}][${number}]`, 'submit')),
    );
    return results.every((errors) => errors.length === 0);
  };

  const next = async () => {
    if (await validateStep()) setStep((current) => current + 1);
  };

  function finish(value: Values) {
    if (!type) return;
    const title = value.title.trim();
    const size = initial ? undefined : type.defaultSize;
    if (isForm) {
      const action = actions.get(value.sources[0] ?? '');
      if (!action) return;
      const fields = fieldsFor(action.id);
      // While the action stays the same, inputs set in code are kept: a fixed value, and
      // anything on a key this step has no picker for. A binding the author cleared is dropped.
      const kept =
        initial?.type === type.type && savedForm.action === action.id ? savedForm.inputs : {};
      const inputs = Object.fromEntries(
        Object.entries(kept).filter(
          ([key, saved]) =>
            !fields.some((field) => field.key === key) ||
            !(isContextBinding(saved) || isVariableBinding(saved)),
        ),
      );
      const bound = new Map<string, string>();
      fields.forEach((field, j) => {
        const key = value.bindings[0]?.[j];
        if (key) bound.set(field.key, key);
      });
      writeBindings(inputs, bound, kept);
      onSave(
        {
          type: type.type,
          title: title || action.name,
          queries: [],
          options: {
            action: action.id,
            // A binding is plain JSON too. Its type says so less directly than JsonValue does.
            ...(Object.keys(inputs).length > 0 && { inputs: inputs as JsonValue }),
          },
        },
        size,
      );
      return;
    }
    // When the type stays the same, settings and queries the wizard has no input for are kept.
    const same = initial?.type === type.type ? initial : undefined;
    const options = {
      ...omit(same?.options ?? {}, optionFields.fields),
      ...collect(optionFields.fields, value.options),
    };
    const queries: WidgetQuery[] = [];
    const used = new Set<WidgetQuery>();
    const issues = issuesOf(type.optionsSchema, options, '');
    slots.forEach(([slot], i) => {
      // The query the wizard showed for this slot is replaced, even when the slot is now empty.
      const saved = same?.queries.find((query) => query.slot === slot);
      if (saved) used.add(saved);
      const source = dataSources.get(value.sources[i] ?? '');
      if (!source) return;
      const kept = keptParams(slot, source);
      const fields = fieldsOf(source);
      const raw = value.params[i] ?? [];
      const bound = new Map<string, string>();
      fields.forEach((field, j) => {
        const key = value.bindings[i]?.[j];
        if (key) bound.set(field.key, key);
      });
      const unbound = fields.flatMap((field, j) =>
        bound.has(field.key) ? [] : [{ field, raw: raw[j] ?? '' }],
      );
      const literal = collect(
        unbound.map((entry) => entry.field),
        unbound.map((entry) => entry.raw),
      );
      // Bound params only have a value at runtime, so their problems are left to the query. That
      // goes for a binding made in code on a param the form has no field for, too.
      const runtime = [
        ...bound.keys(),
        ...Object.keys(kept).filter(
          (key) => isVariableBinding(kept[key]) && !fields.some((field) => field.key === key),
        ),
      ];
      issues.push(...issuesOf(source.paramsSchema, literal, `${source.name}: `, runtime));
      const params: Params = { ...omit(kept, fields), ...literal };
      writeBindings(params, bound, kept);
      queries.push({
        slot,
        dataSourceId: source.id,
        ...(Object.keys(params).length > 0 && { params }),
      });
    });
    // A second query for a slot, say, can only come from code; leave those as they were.
    queries.push(...(same?.queries.filter((query) => !used.has(query)) ?? []));
    setSchemaIssues(issues);
    if (issues.length > 0) return;
    onSave(
      {
        type: type.type,
        ...(title && { title }),
        queries,
        ...(Object.keys(options).length > 0 && { options }),
      },
      size,
    );
  }

  // A form needs an action to run, so it's only offered when the host registered one.
  const offered = widgetTypes
    .list()
    .filter((option) => !isFormType(option) || actions.size > 0 || option.type === initial?.type);
  const stepNames = [
    labels.chooseWidgetType,
    isForm ? labels.chooseAction : labels.chooseData,
    labels.widgetSettings,
  ];
  // Step 2 has one picker per data slot, or one for a form's action.
  const pickers = isForm
    ? [{ key: '', label: labels.action, required: true, options: actions.list(), shapes: [] }]
    : slots.map(([key, slot]) => ({
        key,
        label: labels.dataFor(slot.label ?? key),
        required: slot.required !== false,
        options: matching(slot.shapes),
        shapes: slot.shapes,
      }));
  const fieldValidator = (field: FormField) => ({
    onBlur: ({ value }: { value: string }) => checkValue(field, value, labels),
    onSubmit: ({ value }: { value: string }) => checkValue(field, value, labels),
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (step < 2) void next();
        else void form.handleSubmit();
      }}
      className="tl:flex tl:flex-col tl:gap-4 tl:p-5"
    >
      <header className="tl:flex tl:flex-col tl:gap-1">
        <h2 id={headingId} className="tl:text-base tl:font-semibold">
          {initial ? labels.editWidgetTitle : labels.wizardTitle}
        </h2>
        <h3
          ref={stepHeading}
          tabIndex={-1}
          className="tl:text-sm tl:text-muted-foreground tl:outline-none"
        >
          {labels.wizardStep(step + 1, 3)}: {stepNames[step]}
        </h3>
      </header>

      {step === 0 && (
        <fieldset className="tl:m-0 tl:flex tl:flex-col tl:gap-2 tl:border-0 tl:p-0">
          <legend className="tl:sr-only">{labels.chooseWidgetType}</legend>
          {offered.map((option) => (
            <label
              key={option.type}
              className={cn(
                'tl:flex tl:cursor-pointer tl:items-start tl:gap-3 tl:rounded-md tl:border tl:border-border tl:p-3 tl:text-sm',
                option.type === typeId && 'tl:border-foreground/60 tl:bg-accent',
              )}
            >
              <input
                type="radio"
                name="tl-widget-type"
                value={option.type}
                checked={option.type === typeId}
                onChange={() => chooseType(option.type)}
                className="tl:mt-0.5 tl:accent-current"
              />
              <span className="tl:flex tl:flex-col tl:gap-0.5">
                <span className="tl:font-medium">{option.name}</span>
                {option.description && (
                  <span className="tl:text-muted-foreground">{option.description}</span>
                )}
              </span>
            </label>
          ))}
          {typeError && (
            <p role="alert" className="tl:text-xs tl:text-destructive">
              {labels.fieldRequired}
            </p>
          )}
        </fieldset>
      )}

      {step === 1 &&
        pickers.map(({ key, label, required, options, shapes }, i) => {
          const sourceId = sourceIds[i] ?? '';
          const params = fieldsFor(sourceId);
          const kept = isForm ? {} : keptParams(key, dataSources.get(sourceId));
          const chosen = isForm ? actions.get(sourceId) : undefined;
          const rows = params.map((param, j) => {
            const binding = bindingKeys[i]?.[j] ?? '';
            const keys = bindableKeys(param, contextFields);
            const boundTo = keys.find((key) => `ctx:${key.key}` === binding);
            const filters = bindableVariables(param, variableDefinitions);
            const filter = filters.find((entry) => `var:${entry.ref}` === binding);
            // A saved binding to a filter that's gone, or that no longer fits the param.
            const lost = binding.startsWith('var:') && !filter ? binding.slice(4) : null;
            const choices = [
              ...keys.map((key) => [`ctx:${key.key}`, labels.contextValue(key.label)]),
              ...filters.map(({ ref, variable, part }) => [
                `var:${ref}`,
                (part === 'from'
                  ? labels.variableDateFrom
                  : part
                    ? labels.variableDateTo
                    : labels.variableValue)(variable.label ?? variable.name),
              ]),
              ...(lost === null ? [] : [[binding, labels.variableUnavailable(lost)]]),
            ] as [string, string][];
            // A form input with nothing to bind to is simply left to the viewer.
            if (isForm && choices.length === 0) return null;
            const old = kept[param.key];
            const waits =
              filter &&
              filter.variable.type !== 'text' &&
              filter.variable.default === undefined &&
              !(isVariableBinding(old) && old.$var === filter.ref && 'default' in old);
            const lostId = `${headingId}-${i}-${j}`;
            return (
              <div key={`${sourceId}:${param.key}`} className="tl:flex tl:flex-col tl:gap-2">
                {choices.length > 0 && (
                  <BindingSelect
                    label={labels.valueSource(param.label)}
                    value={boundTo || filter || lost !== null ? binding : ''}
                    choices={choices}
                    fixedLabel={isForm ? labels.formViewerFills : labels.fixedValue}
                    describedBy={lost === null ? undefined : lostId}
                    onChange={(key) => form.setFieldValue(`bindings[${i}][${j}]`, key)}
                  />
                )}
                {boundTo || filter ? (
                  <p className="tl:text-xs tl:text-muted-foreground">
                    {boundTo
                      ? labels.boundToContext(param.label, boundTo.label)
                      : labels.boundToVariable(param.label)}
                    {isForm
                      ? ` ${labels.formInputLocked}`
                      : waits && ` ${labels.boundToVariableWaits}`}
                  </p>
                ) : lost !== null ? (
                  <p id={lostId} className="tl:text-xs tl:text-destructive">
                    {labels.boundToUnavailableVariable(param.label, lost)}
                  </p>
                ) : (
                  !isForm && (
                    <form.Field name={`params[${i}][${j}]`} validators={fieldValidator(param)}>
                      {(field) => (
                        <Field
                          field={param}
                          value={field.state.value ?? ''}
                          error={field.state.meta.errors[0] as string | undefined}
                          onChange={field.handleChange}
                          onBlur={field.handleBlur}
                        />
                      )}
                    </form.Field>
                  )
                )}
              </div>
            );
          });
          const typed = params.filter((_, j) => !bindingKeys[i]?.[j]).map((param) => param.label);
          const unsupported = describeFields(chosen?.inputSchema).unsupported;
          return (
            <section key={key} className="tl:flex tl:flex-col tl:gap-3">
              {options.length === 0 && !isForm ? (
                <p className="tl:text-sm">
                  <span className="tl:font-medium">{label}</span>{' '}
                  <span className="tl:text-muted-foreground">
                    {labels.noMatchingDataSource(shapes)}
                  </span>
                </p>
              ) : (
                <form.Field
                  name={`sources[${i}]`}
                  validators={{
                    onSubmit: ({ value }) =>
                      required && !value ? labels.fieldRequired : undefined,
                  }}
                >
                  {(field) => (
                    <SourceSelect
                      label={label}
                      value={field.state.value ?? ''}
                      required={required}
                      sources={options}
                      help={chosen?.description}
                      error={field.state.meta.errors[0] as string | undefined}
                      noneLabel={labels.noDataSource}
                      onChange={(id) => chooseSource(i, id)}
                    />
                  )}
                </form.Field>
              )}
              {rows.some(Boolean) && (
                <div className="tl:flex tl:flex-col tl:gap-3 tl:border-l-2 tl:border-border tl:pl-3">
                  {rows}
                </div>
              )}
              {chosen && (typed.length > 0 || params.length === 0) && (
                <p className="tl:text-xs tl:text-muted-foreground">
                  {typed.length > 0 ? labels.formViewerFields(typed) : labels.formNoInputs}
                </p>
              )}
              {unsupported.length > 0 && (
                <p className="tl:text-xs tl:text-muted-foreground">
                  {labels.formUnsupported(unsupported)}
                </p>
              )}
            </section>
          );
        })}

      {step === 2 && (
        <div className="tl:flex tl:flex-col tl:gap-3">
          <form.Field name="title">
            {(field) => (
              <Field
                field={{ key: 'title', label: labels.widgetTitle, kind: 'text', required: false }}
                value={field.state.value}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
          {optionFields.fields.map((option, j) => (
            <form.Field key={option.key} name={`options[${j}]`} validators={fieldValidator(option)}>
              {(field) => (
                <Field
                  field={option}
                  value={field.state.value ?? ''}
                  error={field.state.meta.errors[0] as string | undefined}
                  onChange={field.handleChange}
                  onBlur={field.handleBlur}
                />
              )}
            </form.Field>
          ))}
          {optionFields.unsupported.length > 0 && (
            <p className="tl:text-xs tl:text-muted-foreground">{labels.settingsInCode}</p>
          )}
          {schemaIssues.length > 0 && (
            <ul role="alert" className="tl:m-0 tl:pl-4 tl:text-xs tl:text-destructive">
              {schemaIssues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <footer className="tl:flex tl:flex-wrap tl:items-center tl:justify-end tl:gap-2">
        <button
          type="button"
          onClick={onCancel}
          className={cn(buttonClass, 'tl:mr-auto tl:border tl:border-border tl:px-3 tl:py-1.5')}
        >
          {labels.cancel}
        </button>
        {step > 0 && (
          <button
            type="button"
            onClick={() => setStep((current) => current - 1)}
            className={cn(buttonClass, 'tl:border tl:border-border tl:px-3 tl:py-1.5')}
          >
            {labels.back}
          </button>
        )}
        <button
          type="submit"
          className={cn(
            buttonClass,
            'tl:bg-primary tl:px-3 tl:py-1.5 tl:text-primary-foreground tl:hover:bg-primary tl:hover:text-primary-foreground tl:hover:opacity-90',
          )}
        >
          {step < 2 ? labels.next : initial ? labels.save : labels.add}
        </button>
      </footer>
    </form>
  );
}

/**
 * Writes each chosen binding into `params`. One that still reads the same thing is kept as it
 * was saved, with its default.
 */
function writeBindings(params: Params, bound: Map<string, string>, kept: Params): void {
  for (const [param, key] of bound) {
    const old = kept[param];
    const ref = key.slice(4);
    if (key.startsWith('var:')) {
      params[param] = isVariableBinding(old) && old.$var === ref ? old : bindVariable(ref);
    } else params[param] = isContextBinding(old) && old.$ctx === ref ? old : bind(ref);
  }
}

/** `values` without the keys the form has inputs for. */
function omit<T>(values: Record<string, T>, fields: readonly FormField[]): Record<string, T> {
  const shown = new Set(fields.map((field) => field.key));
  return Object.fromEntries(Object.entries(values).filter(([key]) => !shown.has(key)));
}

function SourceSelect({
  label,
  value,
  required,
  sources,
  help,
  error,
  noneLabel,
  onChange,
}: {
  label: string;
  value: string;
  required: boolean;
  /** Data sources, or the actions a form can run. */
  sources: readonly { id: string; name: string }[];
  help?: string;
  error?: string;
  noneLabel: string;
  onChange: (id: string) => void;
}) {
  const id = useId();
  return (
    <div className="tl:flex tl:flex-col tl:gap-1.5 tl:text-sm">
      <label htmlFor={id} className="tl:font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
        }
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      >
        {(!required || value === '') && (
          <option value="" disabled={required}>
            {required ? '' : noneLabel}
          </option>
        )}
        {sources.map((source) => (
          <option key={source.id} value={source.id}>
            {source.name}
          </option>
        ))}
      </select>
      {help && (
        <p id={`${id}-help`} className="tl:text-xs tl:text-muted-foreground">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="tl:text-xs tl:text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function BindingSelect({
  label,
  value,
  choices,
  fixedLabel,
  describedBy,
  onChange,
}: {
  label: string;
  value: string;
  /** Each binding the param can take, as its form value and the text to show. */
  choices: readonly [string, string][];
  fixedLabel: string;
  describedBy?: string;
  onChange: (key: string) => void;
}) {
  const id = useId();
  return (
    <div className="tl:flex tl:flex-col tl:gap-1.5 tl:text-sm">
      <label htmlFor={id} className="tl:font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      >
        <option value="">{fixedLabel}</option>
        {choices.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

// Moving and resizing a tile with the keyboard only happens while editing, so it loads here.
export { nudgeLayout } from '../keyboard-layout';
