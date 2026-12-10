import { describe, expect, it } from 'vitest';
import { bindVariable, type Params } from './bindings';
import {
  createDashboard,
  isVariableValue,
  validateDashboard,
  variableDefaults,
  type Dashboard,
  type DashboardVariable,
} from './dashboard';

const all: DashboardVariable[] = [
  { name: 'search', type: 'text', label: 'Search', default: 'tea' },
  { name: 'minOrders', type: 'number', label: 'Minimum orders', default: 10 },
  {
    name: 'region',
    type: 'select',
    label: 'Region',
    default: 'north',
    options: [{ value: 'north', label: 'North' }, { value: 'south' }],
  },
  {
    name: 'period',
    type: 'dateRange',
    label: 'Period',
    default: { from: '2026-11-01', to: '2026-11-30' },
  },
];

function withVariables(variables: unknown, params?: Params): unknown {
  return {
    version: 2,
    variables,
    layout: { lg: [{ i: 'w1', x: 0, y: 0, w: 6, h: 4 }] },
    widgets: [
      { id: 'w1', type: 'line', queries: [{ slot: 'primary', dataSourceId: 'd', params }] },
    ],
  };
}

function errorsOf(variables: unknown) {
  const result = validateDashboard(withVariables(variables));
  return result.ok ? [] : result.errors;
}

describe('validateDashboard: variables', () => {
  it('accepts every type with a default', () => {
    const input = withVariables(all);
    expect(validateDashboard(input)).toEqual({ ok: true, dashboard: input, warnings: [] });
  });

  it('accepts every type without a default or label', () => {
    const bare = all.map(({ default: _default, label: _label, ...rest }) => rest);
    const input = withVariables(bare);
    expect(validateDashboard(input)).toEqual({ ok: true, dashboard: input, warnings: [] });
  });

  it('accepts a dashboard with no variables, or an empty list', () => {
    expect(validateDashboard(createDashboard()).ok).toBe(true);
    expect(Object.hasOwn(createDashboard(), 'variables')).toBe(false);
    expect(validateDashboard(withVariables([])).ok).toBe(true);
  });

  it('keeps fields it does not know on variables and options', () => {
    const input = withVariables([
      {
        name: 'region',
        type: 'select',
        hint: 'Pick one',
        options: [{ value: 'north', icon: 'compass' }],
      },
    ]);
    expect(validateDashboard(input)).toMatchObject({ ok: true, dashboard: input });
  });

  it('keeps options on a variable that is not a select, without checking them', () => {
    const input = withVariables([{ name: 'search', type: 'text', options: 'anything' }]);
    expect(validateDashboard(input)).toMatchObject({ ok: true, dashboard: input });
  });

  it.each([
    ['not a list', { search: 'x' }, 'variables'],
    ['a variable that is not an object', ['search'], 'variables[0]'],
    ['a missing name', [{ type: 'text' }], 'variables[0].name'],
    ['an unknown type', [{ name: 'a', type: 'color' }], 'variables[0].type'],
    ['a label that is not text', [{ name: 'a', type: 'text', label: 3 }], 'variables[0].label'],
    ['a select without options', [{ name: 'a', type: 'select' }], 'variables[0].options'],
    [
      'an option without a value',
      [{ name: 'a', type: 'select', options: [{ value: 'x' }, { label: 'Y' }] }],
      'variables[0].options[1].value',
    ],
    [
      'an option with an empty value',
      [{ name: 'a', type: 'select', options: [{ value: '' }] }],
      'variables[0].options[0].value',
    ],
  ])('reports %s at its path', (_case, variables, path) => {
    expect(errorsOf(variables).map((error) => error.path)).toEqual([path]);
  });

  it('takes 50 variables and refuses 51', () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ name: `v${index}`, type: 'text' }));
    expect(errorsOf(many(50))).toEqual([]);
    expect(errorsOf(many(51))).toEqual([
      { path: 'variables', message: 'A dashboard takes at most 50 variables.' },
    ]);
  });

  it.each(['', '1st', 'has space', 'a.b', 'a-b', '__proto__', '_a', 'é', 'a'.repeat(65)])(
    'refuses the name %j',
    (name) => {
      expect(errorsOf([{ name, type: 'text' }])).toEqual([
        {
          path: 'variables[0].name',
          message: `Invalid variable name "${name}". Start with a letter, then use letters, digits or underscores, 64 characters at most.`,
        },
      ]);
    },
  );

  it.each(['a', 'A', 'region_2', 'constructor', 'toString', 'a'.repeat(64)])(
    'takes the name %j',
    (name) => {
      expect(errorsOf([{ name, type: 'text' }])).toEqual([]);
    },
  );

  it('refuses two variables with the same name, and treats case as different', () => {
    expect(
      errorsOf([
        { name: 'region', type: 'text' },
        { name: 'Region', type: 'text' },
        { name: 'region', type: 'number' },
      ]),
    ).toEqual([{ path: 'variables[2]', message: 'Duplicate variable name "region".' }]);
  });

  it.each([3, null, ['a'], { from: 'a' }])('refuses the text default %j', (value) => {
    expect(errorsOf([{ name: 'a', type: 'text', default: value }])).toEqual([
      { path: 'variables[0].default', message: 'The default of a text variable must be a string.' },
    ]);
  });

  it.each(['3', null, Number.NaN, Number.POSITIVE_INFINITY])(
    'refuses the number default %j',
    (value) => {
      expect(errorsOf([{ name: 'a', type: 'number', default: value }])).toEqual([
        {
          path: 'variables[0].default',
          message: 'The default of a number variable must be a number.',
        },
      ]);
    },
  );

  it('takes 0 and an empty string as defaults', () => {
    expect(
      errorsOf([
        { name: 'a', type: 'number', default: 0 },
        { name: 'b', type: 'text', default: '' },
      ]),
    ).toEqual([]);
  });

  it('wants between 1 and 200 options on a select', () => {
    const options = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ value: `o${index}` }));
    const message = 'A select variable needs between 1 and 200 options.';
    expect(errorsOf([{ name: 'a', type: 'select', options: [] }])).toEqual([
      { path: 'variables[0].options', message },
    ]);
    expect(errorsOf([{ name: 'a', type: 'select', options: options(201) }])).toEqual([
      { path: 'variables[0].options', message },
    ]);
    expect(errorsOf([{ name: 'a', type: 'select', options: options(200) }])).toEqual([]);
  });

  it('refuses a repeated option value', () => {
    expect(
      errorsOf([{ name: 'a', type: 'select', options: [{ value: 'x' }, { value: 'x' }] }]),
    ).toEqual([{ path: 'variables[0].options[1]', message: 'Duplicate option value "x".' }]);
  });

  it.each(['west', 'North', 3, null])('refuses the select default %j', (value) => {
    expect(
      errorsOf([{ name: 'a', type: 'select', options: [{ value: 'north' }], default: value }]),
    ).toEqual([
      {
        path: 'variables[0].default',
        message: 'The default must be the value of one of the options.',
      },
    ]);
  });

  it.each([
    null,
    '2026-11-01',
    ['2026-11-01', '2026-11-30'],
    { from: '2026-11-01' },
    { from: '2026-11-01', to: 20261130 },
    { from: '2026-11-30', to: '2026-11-01' },
    { from: '2026-02-30', to: '2026-03-01' },
    { from: '2026-01-01', to: '2026-13-01' },
    { from: '2025-02-29', to: '2025-03-01' },
    { from: '2026-1-1', to: '2026-01-02' },
    { from: '2026-01-01T00:00:00Z', to: '2026-01-02' },
    { from: ' 2026-01-01', to: '2026-01-02' },
    { from: '2026-01-01', to: '2026-01-02\n' },
  ])('refuses the date range default %j', (value) => {
    expect(errorsOf([{ name: 'a', type: 'dateRange', default: value }])).toEqual([
      {
        path: 'variables[0].default',
        message:
          'A date range default must be { "from", "to" } with real YYYY-MM-DD dates and "from" on or before "to".',
      },
    ]);
  });

  it.each([
    { from: '2026-11-01', to: '2026-11-01' },
    { from: '2024-02-29', to: '2024-03-01' },
    { from: '0001-01-01', to: '9999-12-31' },
  ])('takes the date range default %j', (value) => {
    expect(errorsOf([{ name: 'a', type: 'dateRange', default: value }])).toEqual([]);
  });

  it('reports every variable problem in one pass, with widget problems', () => {
    const input = withVariables([
      { name: '1', type: 'text', default: 1 },
      { name: 'b', type: 'select', options: [] },
    ]) as Dashboard;
    const result = validateDashboard({ ...input, widgets: [input.widgets[0], input.widgets[0]] });
    expect(result.ok ? [] : result.errors.map((error) => error.path)).toEqual([
      'variables[0].name',
      'variables[0].default',
      'variables[1].options',
      'widgets[1]',
    ]);
  });
});

describe('validateDashboard: variable bindings', () => {
  const warningsOf = (params: Params) => {
    const result = validateDashboard(withVariables(all, params));
    return result.ok ? result.warnings : 'failed';
  };

  it('accepts bindings to declared variables and to the ends of a date range', () => {
    expect(
      warningsOf({
        region: bindVariable('region'),
        period: bindVariable('period'),
        from: bindVariable('period.from'),
        to: bindVariable('period.to', null),
      }),
    ).toEqual([]);
  });

  it.each(['nope', 'nope.from', 'Region', 'constructor', '__proto__', '.from'])(
    'warns that %j is not a variable',
    (name) => {
      const reported = name.startsWith('.') ? name : name.split('.')[0];
      expect(warningsOf({ p: bindVariable(name) })).toEqual([
        {
          path: 'widgets[0].queries[0].params.p',
          message: `Unknown variable "${reported}". Add it to "variables" or fix the name.`,
        },
      ]);
    },
  );

  it.each([
    ['region.from', 'region', 'from'],
    ['search.length', 'search', 'length'],
    ['period.start', 'period', 'start'],
    ['period.from.x', 'period', 'from.x'],
    ['period.', 'period', ''],
  ])('warns that %j names a part the variable lacks', (binding, name, part) => {
    expect(warningsOf({ p: bindVariable(binding) })).toEqual([
      {
        path: 'widgets[0].queries[0].params.p',
        message: `Variable "${name}" has no "${part}". Only a date range has parts: "from" and "to".`,
      },
    ]);
  });

  it('leaves nested and malformed bindings alone: they are literals', () => {
    expect(
      warningsOf({
        nested: { filter: { $var: 'nope' } },
        extra: { $var: 'nope', other: 1 },
        both: { $var: 'nope', $ctx: 'nope' },
        empty: { $var: '' },
        list: [{ $var: 'nope' }],
      }),
    ).toEqual([]);
  });

  it('warns without any registry, next to the other warnings', () => {
    const input = withVariables(undefined, { p: bindVariable('region') }) as Dashboard;
    const result = validateDashboard({ ...input, layout: { lg: [] } });
    expect(result.ok && result.warnings.map((warning) => warning.path)).toEqual([
      'widgets[0]',
      'widgets[0].queries[0].params.p',
    ]);
  });
});

describe('validateDashboard: version', () => {
  it('says to use loadDashboard for a version 1 dashboard', () => {
    expect(validateDashboard({ version: 1, layout: { lg: [] }, widgets: [] })).toEqual({
      ok: false,
      errors: [
        {
          path: 'version',
          message:
            'This dashboard is version 1, and validateDashboard checks version 2. Use loadDashboard, which upgrades saved dashboards first.',
        },
      ],
      warnings: [],
    });
  });

  it.each([0, -1, 1.5, '1', 3, undefined])(
    'reports version %j as a plain schema error',
    (version) => {
      const result = validateDashboard({ version, layout: { lg: [] }, widgets: [] });
      expect(result).toMatchObject({ ok: false, errors: [{ path: 'version' }] });
      if (!result.ok) expect(result.errors[0]?.message).not.toMatch(/loadDashboard/);
    },
  );
});

describe('variableDefaults', () => {
  it('returns each default by name', () => {
    expect(variableDefaults(all)).toEqual({
      search: 'tea',
      minOrders: 10,
      region: 'north',
      period: { from: '2026-11-01', to: '2026-11-30' },
    });
  });

  it('starts a text variable empty and leaves the others out', () => {
    const bare = all.map(({ default: _default, ...rest }) => rest) as DashboardVariable[];
    expect(variableDefaults(bare)).toEqual({ search: '' });
  });

  it('keeps a default of 0', () => {
    expect(variableDefaults([{ name: 'n', type: 'number', default: 0 }])).toEqual({ n: 0 });
  });

  it('returns an empty object for no variables', () => {
    expect(variableDefaults()).toEqual({});
    expect(variableDefaults([])).toEqual({});
  });

  it('stores a name such as "constructor" as an own property', () => {
    const values = variableDefaults([
      { name: 'constructor', type: 'text', default: 'x' },
      { name: 'toString', type: 'number', default: 1 },
    ]);
    expect(Object.hasOwn(values, 'constructor')).toBe(true);
    expect(values).toEqual({ constructor: 'x', toString: 1 });
    expect(Object.getPrototypeOf(values)).toBe(Object.prototype);
  });
});

describe('isVariableValue', () => {
  const [text, number, select, range] = all as [
    DashboardVariable,
    DashboardVariable,
    DashboardVariable,
    DashboardVariable,
  ];

  it('takes any string for a text variable, the empty one included', () => {
    expect(isVariableValue(text, '')).toBe(true);
    expect(isVariableValue(text, ' tea ')).toBe(true);
    for (const value of [1, null, undefined, {}, ['tea']]) {
      expect(isVariableValue(text, value)).toBe(false);
    }
  });

  it('takes a finite number for a number variable, and no numeric string', () => {
    for (const value of [0, -1.5, 1e21]) expect(isVariableValue(number, value)).toBe(true);
    for (const value of ['5', NaN, Infinity, -Infinity, null, undefined, [5], {}]) {
      expect(isVariableValue(number, value)).toBe(false);
    }
  });

  it("takes the value of one of a select's options, not its label", () => {
    expect(isVariableValue(select, 'north')).toBe(true);
    expect(isVariableValue(select, 'south')).toBe(true);
    for (const value of ['North', 'west', '', 0, null, undefined, { value: 'north' }]) {
      expect(isVariableValue(select, value)).toBe(false);
    }
  });

  it('takes a date range of two real dates in order', () => {
    expect(isVariableValue(range, { from: '2026-01-01', to: '2026-01-01' })).toBe(true);
    expect(isVariableValue(range, { from: '2024-02-29', to: '2026-12-31', note: 'kept' })).toBe(
      true,
    );
    for (const value of [
      { from: '2026-02-01', to: '2026-01-31' },
      { from: '2026-02-30', to: '2026-03-01' },
      { from: '2026-1-1', to: '2026-01-02' },
      { from: '2026-01-01T00:00:00Z', to: '2026-01-02' },
      { from: '2026-01-01' },
      { to: '2026-01-01' },
      { from: 20260101, to: 20260102 },
      ['2026-01-01', '2026-01-02'],
      '2026-01-01',
      7,
      null,
      undefined,
    ]) {
      expect(isVariableValue(range, value)).toBe(false);
    }
  });

  it('reads the ends of a date range as own properties only', () => {
    const inherited = Object.create({ from: '2026-01-01', to: '2026-01-02' }) as unknown;
    expect(isVariableValue(range, inherited)).toBe(false);
    expect(isVariableValue(range, Object.assign(Object.create(null), range.default))).toBe(true);
  });

  it('agrees with validateDashboard about what a default may be', () => {
    const candidates = ['north', '', 5, NaN, null, { from: '2026-01-01', to: '2026-01-02' }, []];
    for (const variable of all) {
      for (const value of candidates) {
        const ok = errorsOf([{ ...variable, default: value }]).length === 0;
        expect(ok).toBe(isVariableValue(variable, value));
      }
    }
  });
});
