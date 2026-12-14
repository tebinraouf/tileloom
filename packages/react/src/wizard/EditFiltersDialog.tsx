import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Dashboard } from '@tileloom/core';
import type { FormField } from '@tileloom/core/forms';
import { useDashboardContext } from '../dashboard-context';
import type { FilterEditorLabels } from '../labels';
import {
  buttonBase,
  buttonHover,
  cn,
  inputBase,
  inputClass,
  primaryButtonClass,
} from '../lib/utils';
import { FieldInput } from './FieldInput';
import {
  choicesOf,
  MAX_FILTERS,
  newRow,
  rowErrors,
  rowsFrom,
  titleOf,
  variableFrom,
  type FilterEditorText,
  type FilterRow,
  type RowErrors,
} from './filter-rows';

/** The dialog's English strings. They ship in this chunk, not in `defaultLabels`. */
const filterEditorLabels: FilterEditorLabels = {
  intro:
    'Viewers use filters to change what widgets show. To make a widget follow one, edit the widget and pick the filter on its data step.',
  empty: 'This dashboard has no filters yet.',
  newFilter: 'New filter',
  label: 'Label',
  labelHelp: 'What viewers see. Leave it empty to show the name.',
  name: 'Name',
  nameInvalid:
    'Start with a letter, then use letters, digits or underscores, 64 characters at most.',
  nameTaken: 'Another filter has this name.',
  inUse: (count) =>
    `${count === 1 ? '1 widget reads' : `${count} widgets read`} this filter, so its name and type can't be changed here.`,
  type: 'Type',
  typeText: 'Text',
  typeNumber: 'Number',
  typeSelect: 'Dropdown',
  typeDateRange: 'Date range',
  choices: 'Choices',
  choicesHelp:
    'One per line. To show viewers different text, add it after an equals sign, as in "north = North".',
  choicesCount: 'Enter between 1 and 200 choices.',
  choiceRepeated: (value) => `"${value}" is listed more than once.`,
  choiceNoValue: 'Each line needs a value before the equals sign.',
  choicesInCode: "These choices were set in code and can't be edited here.",
  default: 'Default',
  noDefault: 'No default',
  defaultHelp: 'Without a default, widgets that read this filter wait until a viewer sets it.',
  remove: 'Remove',
  add: 'Add filter',
  limit: 'A dashboard takes up to 50 filters.',
  added: 'Filter added',
  removed: (filter) => `Removed ${filter}`,
  updated: 'Filters updated',
};

/** The label key of each variable type, in the order the Type select lists them. */
const TYPES = {
  text: 'typeText',
  number: 'typeNumber',
  select: 'typeSelect',
  dateRange: 'typeDateRange',
} as const;

const muted = 'tl:text-xs tl:text-muted-foreground';

interface EditFiltersDialogProps {
  /** The dashboard on screen. Its variables fill the dialog in. */
  dashboard: Dashboard;
  /** Called once the dialog has closed, however it closed. */
  onClose: () => void;
  /** Gets the change to apply as one edit. It isn't called when nothing changed. */
  onSave: (change: (base: Dashboard) => Dashboard) => void;
}

/**
 * Declares, changes and removes the dashboard's variables, which viewers know as filters. It is mounted when Edit filters is pressed and unmounted when it closes, so each
 * opening starts from the dashboard on screen.
 */
export default function EditFiltersDialog({ dashboard, onClose, onSave }: EditFiltersDialogProps) {
  const { labels, announce } = useDashboardContext();
  const text: FilterEditorText = { ...labels, ...filterEditorLabels, ...labels.filterEditor };
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [rows, setRows] = useState(() => rowsFrom(dashboard));
  // Errors stay hidden until Save has failed once. After that they follow every change.
  const [checking, setChecking] = useState(false);
  // The count goes up with each message, so the same one twice in a row is spoken twice.
  const [status, setStatus] = useState({ count: 0, message: '' });
  // Picks what to focus after the next render, given the cards then on screen. It starts with
  // the first label or Add filter, because the browser would pick the first card itself.
  const focusNext = useRef<((cards: HTMLElement[]) => HTMLElement | null | undefined) | null>(() =>
    dialog.current!.querySelector<HTMLElement>('input, button'),
  );

  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
  }, []);
  useEffect(() => {
    focusNext.current?.([...dialog.current!.querySelectorAll('fieldset')])?.focus();
    focusNext.current = null;
  });

  const errors = rowErrors(rows, text);
  const full = rows.length >= MAX_FILTERS;
  /** Changes the rows, says so in the status line and moves focus once they have rendered. */
  const update = (next: FilterRow[], message: string, focus: typeof focusNext.current) => {
    setRows(next);
    setStatus({ count: status.count + 1, message });
    focusNext.current = focus;
  };

  // At the limit the button stays focusable and says why it does nothing.
  const add = () =>
    full
      ? update(rows, text.limit, null)
      : update([...rows, newRow(rows)], text.added, (cards) =>
          cards.at(-1)!.querySelector('input'),
        );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const count = errors.flatMap((row) => Object.keys(row)).length;
    if (count) {
      setChecking(true);
      const invalid = () => dialog.current!.querySelector<HTMLElement>('[aria-invalid]');
      return update(rows, text.formFixFields(count), invalid);
    }
    // Closed first, so the browser puts focus back on the Edit filters button.
    dialog.current!.close();
    const variables = rows.map(variableFrom);
    if (JSON.stringify(variables) === JSON.stringify(dashboard.variables ?? [])) return;
    onSave(({ variables: _, ...base }) => (variables.length ? { ...base, variables } : base));
    announce(text.updated);
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onClose={onClose}
      className="tl:m-auto tl:max-h-[calc(100dvh-2rem)] tl:w-[min(36rem,calc(100vw-2rem))] tl:overflow-auto tl:rounded-[var(--tl-radius,0.75rem)] tl:border tl:border-border tl:bg-popover tl:p-0 tl:text-popover-foreground tl:shadow-xl tl:backdrop:bg-black/40"
    >
      <form noValidate onSubmit={submit} className="tl:flex tl:flex-col tl:gap-4 tl:p-5">
        <h2 id={id} className="tl:text-base tl:font-semibold">
          {text.editFilters}
        </h2>
        <p className="tl:text-sm tl:text-muted-foreground">{text.intro}</p>
        {rows.length === 0 && <p className="tl:text-sm tl:text-muted-foreground">{text.empty}</p>}
        {rows.map((row, index) => {
          const change = (changed: Partial<FilterRow>) =>
            setRows(
              rows.map((other) => (other === row ? { ...row, ...changed, touched: true } : other)),
            );
          // Focus goes to the next card itself and not to a button on it, so a key held down
          // can't remove that one too.
          const remove = () =>
            update(
              rows.filter((other) => other !== row),
              text.removed(titleOf(row, text)),
              (cards) => cards[index] ?? cards.at(-1) ?? dialog.current!.querySelector('button'),
            );
          return (
            <FilterCard
              key={row.id}
              row={row}
              text={text}
              errors={checking ? errors[index] : undefined}
              onChange={change}
            >
              <Button onClick={remove}>{text.remove}</Button>
            </FilterCard>
          );
        })}
        <Button
          aria-disabled={full}
          onClick={add}
          size="tl:px-3 tl:py-1.5"
          hover={full ? 'tl:hover:bg-transparent tl:hover:text-inherit' : buttonHover}
          className="tl:self-start tl:aria-disabled:cursor-default tl:aria-disabled:opacity-50"
        >
          {text.add}
        </Button>
        <p role="status" className={muted}>
          <span key={status.count}>{status.message}</span>
        </p>
        <footer className="tl:sticky tl:bottom-0 tl:-mx-5 tl:-mb-5 tl:flex tl:justify-end tl:gap-2 tl:border-t tl:border-border tl:bg-popover tl:px-5 tl:py-3">
          <Button
            size="tl:px-3 tl:py-1.5"
            className="tl:me-auto"
            onClick={() => dialog.current!.close()}
          >
            {text.cancel}
          </Button>
          <button type="submit" className={primaryButtonClass}>
            {text.save}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

/** One of the dialog's bordered buttons. Card-sized unless `size` says otherwise. */
function Button({
  size = 'tl:px-2.5 tl:py-1',
  hover = buttonHover,
  className,
  ...props
}: {
  size?: string;
  hover?: string;
  className?: string;
  'aria-disabled'?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={cn(buttonBase, hover, 'tl:border tl:border-border', size, className)}
      {...props}
    />
  );
}

/** What `Field` hands its control: the id its label points at, and its help and error. */
interface ControlProps {
  id: string;
  'aria-describedby': string;
  'aria-invalid': true | undefined;
}

/** A label, a control, and the help and error under it, laid out like `FieldInput`. */
function Field({
  label,
  help,
  error,
  wide,
  children,
}: {
  label: string;
  help?: string;
  error?: string;
  /** Takes both columns of the card. */
  wide?: boolean;
  children: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn('tl:flex tl:flex-col tl:gap-1.5 tl:text-sm', wide && 'tl:sm:col-span-2')}>
      <label htmlFor={id} className="tl:font-medium">
        {label}
      </label>
      {children({ id, 'aria-describedby': `${id}h`, 'aria-invalid': error ? true : undefined })}
      <div id={`${id}h`} className="tl:empty:hidden">
        {help && <p className={muted}>{help}</p>}
        {error && <p className="tl:mt-1.5 tl:text-xs tl:text-destructive">{error}</p>}
      </div>
    </div>
  );
}

function FilterCard({
  row,
  text,
  errors = {},
  onChange,
  children,
}: {
  row: FilterRow;
  text: FilterEditorText;
  errors?: RowErrors;
  onChange: (change: Partial<FilterRow>) => void;
  /** The card's Remove button. */
  children: ReactNode;
}) {
  const { type, readers, fixed } = row;
  // The host's inputs, once editing has loaded them (decisions 191 and 200). A card keeps the
  // field it first had, so the wizard's code arriving late doesn't swap an input in use.
  const { Field: field } = useDashboardContext();
  const [Host] = useState(() => field);
  const Input = Host ?? FieldInput;
  const inUse = readers ? text.inUse(readers) : undefined;
  const typeLabel = text[TYPES[type]];
  /** A text or number input for one of the row's strings, or a read-only one showing `shown`. */
  const input = (
    key: 'label' | 'type' | 'name' | 'value',
    label: string,
    description?: string,
    shown?: string,
  ) => (
    <Input
      field={
        {
          key,
          label,
          description,
          kind: key === 'value' ? type : 'text',
          required: key === 'name',
        } as FormField
      }
      value={shown ?? row[key]}
      error={errors[key as 'name']}
      onChange={(value) => onChange({ [key]: value })}
      readOnly={Boolean(shown)}
    />
  );
  /**
   * A dropdown (with `choices`, pairs of value and text) or a date input. The host's `select` or
   * `date` component draws it when there is one, and this dialog's own control stands in.
   */
  const own = (
    key: 'type' | 'value' | 'from' | 'to',
    label: string,
    pick: (value: string) => void,
    choices?: (readonly [string, string])[],
    help?: string,
    error?: string,
  ) => {
    const value = row[key];
    const built = (
      <Field key={key} label={label} help={help} error={error}>
        {(props) =>
          choices ? (
            <select
              {...props}
              value={choices.some((choice) => choice[0] === value) ? value : ''}
              onChange={(event) => pick(event.target.value)}
              className={inputClass}
            >
              {(key === 'type' ? choices : [['', text.noDefault] as const, ...choices]).map(
                (choice, index) => (
                  <option key={index} value={choice[0]}>
                    {choice[1]}
                  </option>
                ),
              )}
            </select>
          ) : (
            <input
              {...props}
              type="date"
              value={value}
              onChange={(event) => pick(event.target.value)}
              className={inputClass}
            />
          )
        }
      </Field>
    );
    return Host ? (
      <Host
        key={key}
        field={
          choices
            ? {
                key,
                label,
                description: help,
                kind: 'select',
                choices: choices.map((choice) => choice[1]),
                required: key === 'type',
              }
            : { key, label, description: help, kind: 'text', format: 'date', required: false }
        }
        values={choices?.map((choice) => choice[0])}
        value={value}
        error={error}
        onChange={pick}
        fallback={built}
      />
    ) : (
      built
    );
  };

  return (
    <fieldset
      tabIndex={-1}
      className="tl:m-0 tl:min-w-0 tl:rounded-md tl:border tl:border-border tl:p-3 tl:outline-none tl:focus-visible:ring-2 tl:focus-visible:ring-ring"
    >
      <legend className="tl:px-1 tl:text-sm tl:font-semibold">{titleOf(row, text)}</legend>
      <div className="tl:grid tl:gap-3 tl:sm:grid-cols-2">
        {input('label', text.label, text.labelHelp)}
        {inUse
          ? input('type', text.type, inUse, typeLabel)
          : own(
              'type',
              text.type,
              (value) =>
                onChange({ type: value as FilterRow['type'], value: '', from: '', to: '' }),
              Object.entries(TYPES).map(([value, key]) => [value, text[key]]),
            )}
        {type === 'select' && (
          <Field
            label={text.choices}
            help={fixed ? text.choicesInCode : text.choicesHelp}
            error={errors.choices}
            wide
          >
            {(props) => (
              <textarea
                {...props}
                rows={4}
                value={row.choices}
                readOnly={Boolean(fixed)}
                onChange={(event) => onChange({ choices: event.target.value })}
                className={fixed ? `${inputBase} tl:bg-muted` : inputClass}
              />
            )}
          </Field>
        )}
        {input('name', text.name, inUse, inUse && row.name)}
        {type === 'select'
          ? own(
              'value',
              text.default,
              (value) => onChange({ value }),
              choicesOf(row).map((choice) => [choice.value, choice.label ?? choice.value]),
              text.defaultHelp,
            )
          : type === 'dateRange'
            ? (['from', 'to'] as const).map((end) =>
                own(
                  end,
                  text[end === 'to' ? 'filterDateTo' : 'filterDateFrom'](text.default),
                  (value) => onChange({ [end]: value }),
                  undefined,
                  end === 'to' ? text.defaultHelp : undefined,
                  errors.value,
                ),
              )
            : input('value', text.default, type === 'number' ? text.defaultHelp : '')}
      </div>
      <div className="tl:mt-3 tl:flex tl:justify-end">{children}</div>
    </fieldset>
  );
}
