import {
  isVariableBinding,
  isVariableValue,
  type Dashboard,
  type DashboardVariable,
} from '@tileloom/core';
import type { FormField } from '@tileloom/core/forms';
import type { FilterEditorLabels, Labels } from '../labels';
import { checkValue } from './form-values';

type VariableType = DashboardVariable['type'];
type Choice = { value: string; label?: string };

/** One filter as the Edit filters dialog holds it: every field is the string its input shows. */
export interface FilterRow {
  /** Stable for as long as the dialog is open. Cards are keyed by it, never by name. */
  id: number;
  /** The variable this row was loaded from. A filter added in the dialog has none. */
  original?: DashboardVariable;
  /** False until the author changes something, so an untouched variable is saved as it was. */
  touched?: boolean;
  /** How many widgets read the variable. Its name and type are fixed while this isn't 0. */
  readers: number;
  label: string;
  name: string;
  type: VariableType;
  /** The Choices text box, one choice per line. */
  choices: string;
  /** Choices written in code that the text box can't express. They are saved as they are. */
  fixed?: Choice[];
  /** The default of a text, number or select filter. Empty for none. */
  value: string;
  /** The default of a date range filter. Both empty for none. */
  from: string;
  to: string;
}

/** The dialog's strings and the dashboard's, in one object. */
export type FilterEditorText = FilterEditorLabels & Labels;

/** The messages to show under one row's fields. A field without a problem has no key. */
export interface RowErrors {
  name?: string;
  choices?: string;
  value?: string;
}

export const MAX_FILTERS = 50;

/** Reads the Choices text box: `value` or `value = Label` on each line, blank lines skipped. */
export function parseChoices(text: string): Choice[] {
  return text
    .split(/[\r\n]/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const at = line.indexOf('=');
      const value = at < 0 ? line : line.slice(0, at).trim();
      const label = at < 0 ? '' : line.slice(at + 1).trim();
      return label ? { value, label } : { value };
    });
}

/** Writes choices the way `parseChoices` reads them. */
export const formatChoices = (choices: readonly Choice[]): string =>
  choices.map(({ value, label }) => (label ? `${value} = ${label}` : value)).join('\n');

/** The choices a select row offers now. */
export const choicesOf = (row: FilterRow): Choice[] => row.fixed ?? parseChoices(row.choices);

/** How many widgets have a param or a form input that reads the variable `name`. */
export function countReaders(dashboard: Dashboard, name: string): number {
  return dashboard.widgets.filter((widget) =>
    [...widget.queries.map((query) => query.params), widget.options?.inputs].some((params) =>
      Object.values(params ?? {}).some(
        (value) => isVariableBinding(value) && value.$var.replace(/\.(from|to)$/, '') === name,
      ),
    ),
  ).length;
}

/** The row for one variable. `readers` is how many widgets read it. */
function rowOf(variable: DashboardVariable, id: number, readers: number): FilterRow {
  const options = variable.type === 'select' ? variable.options : [];
  const choices = formatChoices(options);
  const range = variable.type === 'dateRange' ? variable.default : undefined;
  // A value with an equals sign in it, say, wouldn't survive the text box. JSON leaves out a
  // label that is undefined, so only the values and the labels that are set are compared.
  const same =
    JSON.stringify(parseChoices(choices)) ===
    JSON.stringify(options.map(({ value, label }) => ({ value, label })));
  return {
    id,
    original: variable,
    readers,
    label: variable.label ?? '',
    name: variable.name,
    type: variable.type,
    choices,
    fixed: same ? undefined : options,
    value: range ? '' : String(variable.default ?? ''),
    from: range?.from ?? '',
    to: range?.to ?? '',
  };
}

/** The rows the dialog starts with, one per declared variable. */
export const rowsFrom = (dashboard: Dashboard): FilterRow[] =>
  (dashboard.variables ?? []).map((variable, id) =>
    rowOf(variable, id, countReaders(dashboard, variable.name)),
  );

/** A row for Add filter, named with the first of `filter1`, `filter2`, … that no row uses. */
export function newRow(rows: readonly FilterRow[]): FilterRow {
  let count = 1;
  while (rows.some((row) => row.name === `filter${count}`)) count++;
  const id = Math.max(-1, ...rows.map((row) => row.id)) + 1;
  return { ...rowOf({ name: `filter${count}`, type: 'text' }, id, 0), touched: true };
}

/** A card's heading, and the name its messages use. */
export const titleOf = (row: FilterRow, text: FilterEditorText): string =>
  row.label.trim() || row.name || text.newFilter;

const DATES: DashboardVariable = { name: 'a', type: 'dateRange' };
const isRange = (from: string, to: string) => isVariableValue(DATES, { from, to });

/**
 * What is wrong with each row, in the rows' order. The rules are the ones core applies when a
 * dashboard loads, so rows that get an empty object here always save as valid variables.
 */
export function rowErrors(rows: readonly FilterRow[], text: FilterEditorText): RowErrors[] {
  return rows.map((row, index) => {
    const errors: RowErrors = {};
    const { name, value, from, to } = row;
    // An untouched variable is saved as the object it was loaded as, which already passed
    // everything but the check for a name another row has since taken.
    const type = row.touched && row.type;
    if (!name) errors.name = text.fieldRequired;
    else if (!/^[A-Za-z]\w{0,63}$/.test(name)) errors.name = text.nameInvalid;
    else if (rows.findIndex((other) => other.name === name) < index) {
      errors.name = text.nameTaken;
    }
    if (type === 'select' && !row.fixed) {
      const values = parseChoices(row.choices).map((choice) => choice.value);
      const repeated = values.find((choice, at) => values.indexOf(choice) < at);
      if (values.includes('')) errors.choices = text.choiceNoValue;
      else if (repeated) errors.choices = text.choiceRepeated(repeated);
      else if (!values.length || values.length > 200) errors.choices = text.choicesCount;
    }
    // The number check reads nothing but the kind of a field with no limits of its own.
    const invalid =
      type === 'number'
        ? checkValue({ kind: type } as FormField, value, text)
        : type === 'dateRange' && (from || to) && !isRange(from, to)
          ? isRange(from, from) && isRange(to, to)
            ? text.filterDateOrder
            : text.filterDateIncomplete
          : '';
    if (invalid) errors.value = invalid;
    return errors;
  });
}

/** The variable a row stands for. Only call it for a row `rowErrors` has nothing against. */
export function variableFrom(row: FilterRow): DashboardVariable {
  const { original, type, name, value, from, to } = row;
  if (original && !row.touched) return original;
  // Keys tileloom doesn't know about stay on the variable, as they do on a dashboard.
  const next: Record<string, unknown> = { ...original, name, type };
  // Sets a key in place, or removes it when there is nothing to save under it.
  const put = (key: string, content: unknown) => {
    if (content === undefined || content === '') delete next[key];
    else next[key] = content;
  };
  const before = original?.type === 'select' ? original.options : [];
  const options =
    type === 'select'
      ? (row.fixed ??
        parseChoices(row.choices).map((choice) => {
          const option = { ...before.find((old) => old.value === choice.value), ...choice };
          if (!choice.label) delete option.label;
          return option;
        }))
      : undefined;
  put('label', row.label.trim());
  put('options', options);
  put(
    'default',
    type === 'number'
      ? value.trim() && Number(value)
      : type === 'dateRange'
        ? from && { from, to }
        : !options || options.some((option) => option.value === value)
          ? value
          : '',
  );
  return next as unknown as DashboardVariable;
}
