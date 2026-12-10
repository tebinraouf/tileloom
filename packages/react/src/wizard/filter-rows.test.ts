import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  validateDashboard,
  type Dashboard as DashboardJson,
  type DashboardVariable,
} from '@tileloom/core';
import { defaultLabels } from '../labels';
import {
  choicesOf,
  countReaders,
  formatChoices,
  newRow,
  parseChoices,
  rowErrors,
  rowsFrom,
  titleOf,
  variableFrom,
  type FilterEditorText,
  type FilterRow,
} from './filter-rows';

// Only the keys the rules read. The dialog's own English strings are checked in its own tests.
const text = {
  ...defaultLabels,
  newFilter: 'New filter',
  nameInvalid: 'bad name',
  nameTaken: 'taken',
  choicesCount: 'count',
  choiceRepeated: (value: string) => `repeated ${value}`,
  choiceNoValue: 'no value',
} as FilterEditorText;

const empty: DashboardJson = { version: 2, layout: { lg: [] }, widgets: [] };
const withVariables = (variables: DashboardVariable[]): DashboardJson => ({ ...empty, variables });

/** A row as the dialog holds it after the author changed something. */
const row = (change: Partial<FilterRow> = {}): FilterRow => ({
  ...newRow([]),
  name: 'region',
  ...change,
});

describe('parseChoices and formatChoices', () => {
  it('reads one choice per line, with an optional label after the first equals sign', () => {
    expect(parseChoices('north\n  south = The South  \n\n east=East = far\r\nwest =')).toEqual([
      { value: 'north' },
      { value: 'south', label: 'The South' },
      { value: 'east', label: 'East = far' },
      { value: 'west' },
    ]);
  });

  it('keeps a line without a value, so the dialog can point at it', () => {
    expect(parseChoices('= North')).toEqual([{ value: '', label: 'North' }]);
  });

  it('writes choices back the way it reads them', () => {
    expect(formatChoices([{ value: 'north' }, { value: 'south', label: 'South' }])).toBe(
      'north\nsouth = South',
    );
  });

  it('is stable: reading what was written gives the same choices', () => {
    fc.assert(
      fc.property(fc.string(), (typed) => {
        const choices = parseChoices(typed);
        fc.pre(choices.every((choice) => choice.value !== ''));
        expect(parseChoices(formatChoices(choices))).toEqual(choices);
      }),
    );
  });
});

describe('countReaders', () => {
  const widget = (id: string, params: Record<string, unknown>, options?: Record<string, unknown>) =>
    ({
      id,
      type: 'kpi',
      queries: [{ slot: 'primary', dataSourceId: 'orders', params }],
      options,
    }) as DashboardJson['widgets'][number];

  it('counts widgets, not bindings, and follows the two ends of a date range', () => {
    const dashboard: DashboardJson = {
      ...empty,
      widgets: [
        widget('a', { region: { $var: 'region' }, again: { $var: 'region', default: 'x' } }),
        widget('b', { since: { $var: 'period.from' }, until: { $var: 'period.to' } }),
        widget('c', { region: 'region', nested: { deep: { $var: 'region' } } }),
        widget('d', {}, { action: 'create', inputs: { area: { $var: 'region' } } }),
        { id: 'e', type: 'kpi', queries: [{ slot: 'primary', dataSourceId: 'orders' }] },
      ],
    };
    expect(countReaders(dashboard, 'region')).toBe(2);
    expect(countReaders(dashboard, 'period')).toBe(1);
    expect(countReaders(dashboard, 'from')).toBe(0);
    expect(countReaders(dashboard, 'reg')).toBe(0);
  });

  it('reads nothing off the prototype for a variable named like one of its members', () => {
    const dashboard: DashboardJson = { ...empty, widgets: [widget('a', { region: 'north' })] };
    expect(countReaders(dashboard, 'constructor')).toBe(0);
    expect(countReaders(dashboard, 'toString')).toBe(0);
  });
});

describe('rowsFrom', () => {
  it('shows each variable as the strings its inputs hold', () => {
    const rows = rowsFrom(
      withVariables([
        { name: 'q', type: 'text', label: 'Search', default: 'tea' },
        { name: 'top', type: 'number', default: 0 },
        {
          name: 'region',
          type: 'select',
          options: [{ value: 'north', label: 'North' }, { value: 'south' }],
          default: 'south',
        },
        { name: 'period', type: 'dateRange', default: { from: '2026-01-01', to: '2026-01-31' } },
        { name: 'bare', type: 'dateRange' },
      ]),
    );
    expect(
      rows.map(({ id, label, name, type, value, from, to }) => [
        id,
        label,
        name,
        type,
        value,
        from,
        to,
      ]),
    ).toEqual([
      [0, 'Search', 'q', 'text', 'tea', '', ''],
      [1, '', 'top', 'number', '0', '', ''],
      [2, '', 'region', 'select', 'south', '', ''],
      [3, '', 'period', 'dateRange', '', '2026-01-01', '2026-01-31'],
      [4, '', 'bare', 'dateRange', '', '', ''],
    ]);
    expect(rows[2]!.choices).toBe('north = North\nsouth');
    expect(rows.every((entry) => !entry.touched && !entry.fixed && entry.readers === 0)).toBe(true);
  });

  it.each([
    ['an equals sign in a value', [{ value: 'a=b' }]],
    ['a line break in a value', [{ value: 'a\nb' }]],
    ['a carriage return in a label', [{ value: 'a', label: 'b\rc' }]],
    ['a space around a value', [{ value: ' a' }]],
    ['a space around a label', [{ value: 'a', label: 'A ' }]],
    ['an empty label', [{ value: 'a', label: '' }]],
  ])('keeps choices with %s out of the text box', (_, options) => {
    const [entry] = rowsFrom(withVariables([{ name: 'region', type: 'select', options }]));
    expect(entry!.fixed).toBe(options);
    expect(choicesOf(entry!)).toBe(options);
  });

  it('has no rows for a dashboard without variables', () => {
    expect(rowsFrom(empty)).toEqual([]);
  });
});

describe('newRow', () => {
  it('takes the first free name and an id no row has', () => {
    const first = newRow([]);
    expect(first).toMatchObject({
      id: 0,
      name: 'filter1',
      type: 'text',
      touched: true,
      readers: 0,
    });
    const rows = [{ ...first, id: 7 }, row({ id: 3, name: 'filter3' })];
    expect(newRow(rows)).toMatchObject({ id: 8, name: 'filter2' });
  });

  it('saves as a bare text variable', () => {
    expect(variableFrom(newRow([]))).toEqual({ name: 'filter1', type: 'text' });
  });
});

describe('titleOf', () => {
  it('is the label, else the name, else a placeholder', () => {
    expect(titleOf(row({ label: ' Region ' }), text)).toBe('Region');
    expect(titleOf(row({ label: '  ' }), text)).toBe('region');
    expect(titleOf(row({ name: '' }), text)).toBe('New filter');
  });
});

describe('rowErrors', () => {
  const errorsOf = (...rows: FilterRow[]) => rowErrors(rows, text);

  it('finds nothing wrong with a new row', () => {
    expect(errorsOf(newRow([]))).toEqual([{}]);
  });

  it.each([
    ['', 'Required'],
    [' region', 'bad name'],
    ['region ', 'bad name'],
    ['1st', 'bad name'],
    ['a-b', 'bad name'],
    ['é', 'bad name'],
    [`a${'b'.repeat(64)}`, 'bad name'],
  ])('refuses the name %j', (name, message) => {
    expect(errorsOf(row({ name }))).toEqual([{ name: message }]);
  });

  it('takes a name of 64 characters, with digits and underscores', () => {
    expect(errorsOf(row({ name: `a_1${'b'.repeat(61)}` }))).toEqual([{}]);
  });

  it('puts a repeated name on the later row, and compares names exactly', () => {
    const [saved] = rowsFrom(withVariables([{ name: 'region', type: 'text' }]));
    expect(errorsOf(row({ id: 5 }), saved!, row({ id: 6, name: 'Region' }))).toEqual([
      {},
      { name: 'taken' },
      {},
    ]);
  });

  it.each([
    ['', 'count'],
    ['\n \n', 'count'],
    ['= North', 'no value'],
    ['a\n=\na', 'no value'],
    ['a\nb = B\na = again', 'repeated a'],
    [Array.from({ length: 201 }, (_, index) => `v${index}`).join('\n'), 'count'],
  ])('refuses the choices %j', (choices, message) => {
    expect(errorsOf(row({ type: 'select', choices }))).toEqual([{ choices: message }]);
  });

  it('takes 200 choices', () => {
    const choices = Array.from({ length: 200 }, (_, index) => `v${index}`).join('\n');
    expect(errorsOf(row({ type: 'select', choices }))).toEqual([{}]);
  });

  it('leaves choices set in code alone', () => {
    const [entry] = rowsFrom(
      withVariables([{ name: 'region', type: 'select', options: [{ value: 'a=b' }] }]),
    );
    expect(errorsOf({ ...entry!, touched: true })).toEqual([{}]);
  });

  it('checks a number default', () => {
    expect(errorsOf(row({ type: 'number', value: '1e999' }))).toEqual([
      { value: 'Enter a number' },
    ]);
    expect(errorsOf(row({ type: 'number', value: 'abc' }))).toEqual([{ value: 'Enter a number' }]);
    expect(errorsOf(row({ type: 'number', value: ' -2.5 ' }))).toEqual([{}]);
    expect(errorsOf(row({ type: 'number', value: '  ' }))).toEqual([{}]);
  });

  it('checks a date range default', () => {
    const dates = (from: string, to: string) => errorsOf(row({ type: 'dateRange', from, to }));
    expect(dates('', '')).toEqual([{}]);
    expect(dates('2026-01-01', '2026-01-01')).toEqual([{}]);
    expect(dates('2026-01-01', '')).toEqual([{ value: defaultLabels.filterDateIncomplete }]);
    expect(dates('', '2026-01-01')).toEqual([{ value: defaultLabels.filterDateIncomplete }]);
    expect(dates('2026-02-30', '2026-03-01')).toEqual([
      { value: defaultLabels.filterDateIncomplete },
    ]);
    expect(dates('2026-03-02', '2026-03-01')).toEqual([{ value: defaultLabels.filterDateOrder }]);
  });

  it('never complains about the default of a text or select filter', () => {
    expect(errorsOf(row({ value: '  anything = at all ' }))).toEqual([{}]);
    expect(errorsOf(row({ type: 'select', choices: 'a', value: 'gone' }))).toEqual([{}]);
  });
});

describe('variableFrom', () => {
  it('returns an untouched variable as the object it was loaded as', () => {
    const variables: DashboardVariable[] = [
      { name: 'q', type: 'text', label: ' padded ' },
      { name: 'region', type: 'select', options: [{ value: 'a=b', label: '' }] },
    ];
    const rows = rowsFrom(withVariables(variables));
    expect(variableFrom(rows[0]!)).toBe(variables[0]);
    expect(variableFrom(rows[1]!)).toBe(variables[1]);
  });

  it('trims the label and drops it when empty', () => {
    expect(variableFrom(row({ label: '  Region ' }))).toEqual({
      name: 'region',
      type: 'text',
      label: 'Region',
    });
    expect(variableFrom(row({ label: '   ' }))).toEqual({ name: 'region', type: 'text' });
  });

  it('keeps a text default as typed and reads an empty one as none', () => {
    expect(variableFrom(row({ value: ' tea ' }))).toEqual({
      name: 'region',
      type: 'text',
      default: ' tea ',
    });
    expect(variableFrom(row({ value: '' }))).not.toHaveProperty('default');
  });

  it('saves a number default as a number, zero included', () => {
    expect(variableFrom(row({ type: 'number', value: '0' }))).toHaveProperty('default', 0);
    expect(variableFrom(row({ type: 'number', value: ' 2.50 ' }))).toHaveProperty('default', 2.5);
    expect(variableFrom(row({ type: 'number', value: ' ' }))).not.toHaveProperty('default');
  });

  it('saves a date range default as exactly its two ends', () => {
    const [entry] = rowsFrom(
      withVariables([
        {
          name: 'period',
          type: 'dateRange',
          default: { to: '2026-01-31', from: '2026-01-01', zone: 'UTC' } as never,
        },
      ]),
    );
    const saved = variableFrom({ ...entry!, touched: true });
    expect(saved).toEqual({
      name: 'period',
      type: 'dateRange',
      default: { from: '2026-01-01', to: '2026-01-31' },
    });
    expect(variableFrom(row({ type: 'dateRange' }))).not.toHaveProperty('default');
  });

  it('saves the choices, and a default only while its line is still there', () => {
    const typed = row({ type: 'select', choices: 'north = North\nsouth', value: 'south' });
    expect(variableFrom(typed)).toEqual({
      name: 'region',
      type: 'select',
      options: [{ value: 'north', label: 'North' }, { value: 'south' }],
      default: 'south',
    });
    expect(variableFrom({ ...typed, choices: 'north' })).not.toHaveProperty('default');
  });

  it('keeps keys it does not know, on the variable and on each choice that is still there', () => {
    const variable = {
      name: 'region',
      type: 'select',
      label: 'Region',
      team: 'sales',
      options: [
        { value: 'north', label: 'North', color: 'blue' },
        { value: 'south', label: 'South', color: 'red' },
      ],
      default: 'north',
    } as unknown as DashboardVariable;
    const [entry] = rowsFrom(withVariables([variable]));
    const saved = variableFrom({
      ...entry!,
      touched: true,
      label: '',
      choices: 'south\neast = East',
    });
    expect(saved).toEqual({
      name: 'region',
      type: 'select',
      team: 'sales',
      options: [
        { value: 'south', color: 'red' },
        { value: 'east', label: 'East' },
      ],
    });
    // Keys stay where they were, so a change that is taken back saves the same JSON.
    expect(JSON.stringify(variableFrom({ ...entry!, touched: true }))).toBe(
      JSON.stringify(variable),
    );
  });

  it('saves choices set in code untouched when something else on the filter changes', () => {
    const options = [{ value: 'a=b', label: '' }];
    const [entry] = rowsFrom(withVariables([{ name: 'region', type: 'select', options }]));
    const saved = variableFrom({ ...entry!, touched: true, label: 'Region', value: 'a=b' });
    expect(saved).toEqual({
      name: 'region',
      type: 'select',
      label: 'Region',
      options,
      default: 'a=b',
    });
    expect((saved as { options: unknown }).options).toBe(options);
  });

  it('drops the choices and the old default when the type changes', () => {
    const [entry] = rowsFrom(
      withVariables([
        { name: 'region', type: 'select', options: [{ value: 'north' }], default: 'north' },
      ]),
    );
    expect(variableFrom({ ...entry!, touched: true, type: 'number', value: '' })).toEqual({
      name: 'region',
      type: 'number',
    });
  });
});

// Untrusted in both directions: variables come from saved JSON, and rows hold what was typed.
describe('properties', () => {
  const name = fc.stringMatching(/^[A-Za-z]\w{0,8}$/);
  const day = fc
    .date({ min: new Date('2000-01-01'), max: new Date('2099-12-31'), noInvalidDate: true })
    .map((date) => date.toISOString().slice(0, 10));
  const extra = { label: fc.string(), team: fc.string() };
  const variable = (variableName: string): fc.Arbitrary<DashboardVariable> => {
    const base = { name: fc.constant(variableName), ...extra };
    const optional = { requiredKeys: ['name', 'type'] as ('name' | 'type')[] };
    return fc.oneof(
      fc.record({ ...base, type: fc.constant('text' as const), default: fc.string() }, optional),
      fc.record(
        {
          ...base,
          type: fc.constant('number' as const),
          default: fc.double({ noNaN: true, noDefaultInfinity: true }),
        },
        optional,
      ),
      fc.record(
        {
          ...base,
          type: fc.constant('dateRange' as const),
          default: fc
            .tuple(day, day)
            .map(([a, b]) => (a <= b ? { from: a, to: b } : { from: b, to: a })),
        },
        optional,
      ),
      fc
        .uniqueArray(
          fc.record(
            { value: fc.string({ minLength: 1 }), label: fc.string(), color: fc.string() },
            { requiredKeys: ['value'] },
          ),
          { minLength: 1, maxLength: 5, selector: (option) => option.value },
        )
        .chain((options) =>
          fc.record(
            {
              ...base,
              type: fc.constant('select' as const),
              options: fc.constant(options),
              default: fc.constantFrom(...options.map((option) => option.value)),
            },
            { requiredKeys: ['name', 'type', 'options'] },
          ),
        ),
    ) as fc.Arbitrary<DashboardVariable>;
  };
  const variables = fc
    .uniqueArray(name, { maxLength: 6 })
    .chain((names) => fc.tuple(...names.map(variable)));

  const typed = fc.oneof(
    fc.string(),
    name,
    day,
    fc.constantFrom('', ' ', '1', '-0.5', '1e999', '2026-02-30', 'a\nb = B\nc', '= x', '__proto__'),
  );
  const typedRow: fc.Arbitrary<Partial<FilterRow>> = fc.record(
    {
      label: typed,
      name: fc.oneof(name, typed),
      type: fc.constantFrom('text', 'number', 'select', 'dateRange'),
      choices: typed,
      value: typed,
      from: typed,
      to: typed,
    },
    { requiredKeys: [] },
  );

  const variableIssues = (list: DashboardVariable[]) => {
    const result = validateDashboard(JSON.parse(JSON.stringify(withVariables(list))));
    return result.ok ? [] : result.errors.filter((issue) => issue.path.startsWith('variables'));
  };

  it('saves untouched variables as the very objects it was given', () => {
    fc.assert(
      fc.property(variables, (list) => {
        const rows = rowsFrom(withVariables(list));
        expect(rowErrors(rows, text).every((errors) => Object.keys(errors).length === 0)).toBe(
          true,
        );
        rows.map(variableFrom).forEach((saved, index) => expect(saved).toBe(list[index]));
      }),
    );
  });

  it('saves a valid dashboard from any valid one whose rows were only touched', () => {
    fc.assert(
      fc.property(variables, (list) => {
        const rows = rowsFrom(withVariables(list)).map((entry) => ({ ...entry, touched: true }));
        expect(rowErrors(rows, text).every((errors) => Object.keys(errors).length === 0)).toBe(
          true,
        );
        const saved = rows.map(variableFrom);
        expect(variableIssues(saved)).toEqual([]);
        // Keys the dialog doesn't know survive.
        saved.forEach((entry, index) =>
          expect((entry as { team?: string }).team).toBe((list[index] as { team?: string }).team),
        );
      }),
    );
  });

  it('never saves variables that core refuses, whatever was typed', () => {
    fc.assert(
      fc.property(
        variables,
        fc.array(fc.tuple(fc.nat(8), typedRow), { maxLength: 8 }),
        (list, edits) => {
          let rows = rowsFrom(withVariables(list));
          for (const [at, change] of edits) {
            // An edit past the end adds a filter first, as the dialog's button does.
            if (at >= rows.length) rows = [...rows, newRow(rows)];
            const index = Math.min(at, rows.length - 1);
            rows = rows.map((entry, position) =>
              position === index ? { ...entry, ...change, touched: true } : entry,
            );
          }
          const errors = rowErrors(rows, text);
          fc.pre(errors.every((entry) => Object.keys(entry).length === 0));
          expect(variableIssues(rows.map(variableFrom))).toEqual([]);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('never throws, whatever was typed', () => {
    fc.assert(
      fc.property(fc.array(typedRow, { maxLength: 6 }), (changes) => {
        const rows = changes.map((change, id) => ({ ...newRow([]), id, ...change }));
        expect(() => rowErrors(rows, text)).not.toThrow();
        expect(() => rows.map(variableFrom)).not.toThrow();
        expect(() => rows.map((entry) => titleOf(entry, text))).not.toThrow();
      }),
    );
  });
});
