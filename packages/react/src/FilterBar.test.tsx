import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import {
  bindVariable,
  defineDataSource,
  type Dashboard as DashboardJson,
  type DashboardVariable,
} from '@tileloom/core';
import { Dashboard, type DashboardProps } from './Dashboard';
import { FILTER_DEBOUNCE_MS } from './FilterBar';
import { defineWidgetType, type WidgetProps } from './widget-type';

function Echo({ data }: WidgetProps) {
  const result = data.primary?.[0];
  return <p>{result?.shape === 'scalar' ? String(result.data.value) : 'none'}</p>;
}

const echoType = defineWidgetType({
  type: 'echo',
  name: 'Echo',
  inputs: { primary: { shapes: ['scalar'] } },
  component: Echo,
});

const variables: DashboardVariable[] = [
  { name: 'search', type: 'text', label: 'Search' },
  { name: 'floor', type: 'number', label: 'Floor' },
  { name: 'limit', type: 'number', label: 'Limit', default: 10 },
  {
    name: 'region',
    type: 'select',
    label: 'Region',
    default: 'north',
    options: [{ value: 'north', label: 'North' }, { value: 'south' }],
  },
  { name: 'team', type: 'select', options: [{ value: 'a' }, { value: 'b' }] },
  {
    name: 'period',
    type: 'dateRange',
    label: 'Period',
    default: { from: '2026-11-01', to: '2026-11-30' },
  },
  { name: 'span', type: 'dateRange', label: 'Span' },
];

/** What `onVariablesChange` reports while nothing has been changed. */
const defaults = {
  search: '',
  limit: 10,
  region: 'north',
  period: { from: '2026-11-01', to: '2026-11-30' },
};

const widget = (id: string, title: string, params: Record<string, unknown>) => ({
  id,
  type: 'echo',
  title,
  queries: [{ slot: 'primary', dataSourceId: 'echo', params: params as never }],
});

function dashboardWith(list: DashboardVariable[] = variables): DashboardJson {
  return {
    version: 2,
    title: 'Orders',
    variables: list,
    layout: {
      lg: [
        { i: 'region', x: 0, y: 0, w: 4, h: 2 },
        { i: 'search', x: 4, y: 0, w: 4, h: 2 },
        { i: 'fixed', x: 8, y: 0, w: 4, h: 2 },
      ],
    },
    widgets: [
      widget('region', 'By region', { region: bindVariable('region') }),
      widget('search', 'By search', { q: bindVariable('search') }),
      widget('fixed', 'Fixed', { x: 1 }),
    ],
  };
}

function setup(props: Partial<DashboardProps> = {}, dashboard = dashboardWith()) {
  const query = vi.fn(async (params: Record<string, unknown>) => ({
    value: Object.entries(params)
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join(','),
  }));
  const source = defineDataSource({ id: 'echo', name: 'Echo', returns: 'scalar', query });
  const onVariablesChange = vi.fn();
  const all: DashboardProps = {
    dashboard,
    widgetTypes: [echoType],
    dataSources: [source],
    queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    onVariablesChange,
    ...props,
  };
  const view = render(<Dashboard {...all} />);
  const rerender = (next: Partial<DashboardProps>) =>
    view.rerender(<Dashboard {...all} {...next} />);
  const live = () => view.container.querySelector('[aria-live="polite"]')!;
  return { ...view, rerender, query, onVariablesChange, live };
}

const bar = () => screen.getByRole('group', { name: 'Filters' });
const field = (name: string) => within(bar()).getByLabelText(name);
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const pause = (ms = FILTER_DEBOUNCE_MS) => act(() => vi.advanceTimersByTime(ms));
const enter = (input: HTMLElement) => fireEvent.keyDown(input, { key: 'Enter' });
const reset = () => screen.getByRole('button', { name: 'Reset filters' });

afterEach(() => {
  vi.useRealTimers();
});

describe('the filter bar', () => {
  it('is not rendered for a dashboard with no variables', () => {
    const without = setup({}, { ...dashboardWith(), variables: undefined });
    expect(screen.queryByRole('group', { name: 'Filters' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset filters' })).not.toBeInTheDocument();
    const html = without.container.innerHTML;
    without.unmount();
    const empty = setup({}, dashboardWith([]));
    expect(screen.queryByRole('group', { name: 'Filters' })).not.toBeInTheDocument();
    // An empty list renders exactly what no list does.
    expect(empty.container.innerHTML.replace(/_r_\w+_/g, '')).toBe(html.replace(/_r_\w+_/g, ''));
  });

  it("is not rendered when the dashboard can't be loaded", () => {
    setup({}, { ...dashboardWith(), layout: 'nowhere' } as never);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Filters' })).not.toBeInTheDocument();
  });

  it('shows without a title, an Edit button or any widget', () => {
    setup({ canEdit: false }, { version: 2, variables, layout: { lg: [] }, widgets: [] });
    expect(bar()).toBeInTheDocument();
    expect(screen.getByText('This dashboard has no widgets yet.')).toBeInTheDocument();
  });

  it('renders one field per variable in declaration order, then Reset filters', () => {
    setup();
    const controls = [...bar().querySelectorAll('input:not([type="date"]), select, button')].map(
      (element) => element.id.replace(/^.*-/, ''),
    );
    expect(controls).toEqual(['search', 'floor', 'limit', 'region', 'team', '']);
    const dates = [...bar().querySelectorAll('input[type="date"]')].map((input) =>
      input.getAttribute('aria-label'),
    );
    expect(dates).toEqual(['Period, from', 'Period, to', 'Span, from', 'Span, to']);
    expect(bar().lastElementChild).toContainElement(reset());
  });

  it('labels each field with the variable label, or its name', () => {
    setup();
    expect(field('Search')).toHaveAttribute('type', 'text');
    expect(field('Floor')).toHaveAttribute('type', 'number');
    expect(field('Floor')).toHaveAttribute('step', 'any');
    expect(field('Floor')).toHaveAttribute('inputmode', 'decimal');
    expect(field('team')).toBeInstanceOf(HTMLSelectElement);
    expect(screen.getByText('Search')).toHaveAttribute('title', 'Search');
    const period = screen.getByRole('group', { name: 'Period' });
    expect(within(period).getByLabelText('Period, from')).toHaveValue('2026-11-01');
    expect(within(period).getByLabelText('Period, to')).toHaveValue('2026-11-30');
    expect(within(period).getByText('to')).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows the starting value of each variable', () => {
    setup();
    expect(field('Search')).toHaveValue('');
    expect(field('Floor')).toHaveValue(null);
    expect(field('Limit')).toHaveValue(10);
    expect(field('Region')).toHaveValue('north');
    expect(field('team')).toHaveValue('');
    expect(field('Span, from')).toHaveValue('');
  });

  it('offers "Choose…" only on a select without a default, and option labels as text', () => {
    setup();
    const options = (name: string) =>
      within(field(name))
        .getAllByRole('option')
        .map((option) => option.textContent);
    expect(options('Region')).toEqual(['North', 'south']);
    expect(options('team')).toEqual(['Choose…', 'a', 'b']);
  });

  it('renders labels and option labels as text, never as HTML', () => {
    const markup = '<img src=x onerror=alert(1)>';
    setup(
      {},
      dashboardWith([
        { name: 'a', type: 'text', label: markup },
        { name: 'b', type: 'select', label: markup, options: [{ value: 'v', label: markup }] },
        { name: 'c', type: 'dateRange', label: markup },
      ]),
    );
    expect(bar().querySelector('img')).toBeNull();
    expect(screen.getAllByText(markup).length).toBeGreaterThanOrEqual(3);
  });

  it('marks only a number with a default as required', () => {
    setup();
    expect(field('Limit')).toHaveAttribute('aria-required', 'true');
    expect(field('Floor')).not.toHaveAttribute('aria-required');
    expect(field('Search')).not.toHaveAttribute('aria-required');
  });

  it('keeps its controls out of host forms and browser autofill', () => {
    setup();
    for (const control of bar().querySelectorAll('input, select')) {
      expect(control).not.toHaveAttribute('name');
      expect(control).toHaveAttribute('autocomplete', 'off');
      expect(control).not.toBeDisabled();
    }
    expect(reset()).toHaveAttribute('type', 'button');
  });

  // The one-column layout of a narrow dashboard is a container query on these classes, so a
  // server can send it: styles.test.ts checks the rules.
  it('carries the classes the stylesheet lays it out by, whatever the width', () => {
    const spy = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360);
    try {
      const narrow = setup();
      const classes = bar().className;
      expect(bar()).toHaveClass('tl-filters', 'tl:flex-wrap', 'tl:items-start');
      expect(field('Search').parentElement).toHaveClass('tl:w-48');
      expect(screen.getByRole('group', { name: 'Period' })).toHaveClass('tl:w-80');
      expect(reset()).toHaveClass('tl-reset');
      expect(reset().parentElement).toBe(bar());
      narrow.unmount();
      spy.mockReturnValue(1024);
      setup();
      expect(bar().className).toBe(classes);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('a text filter', () => {
  it('applies 400 ms after the last keystroke, not before', () => {
    vi.useFakeTimers();
    const { onVariablesChange, live } = setup();
    type(field('Search'), 't');
    pause(300);
    type(field('Search'), 'te');
    pause(FILTER_DEBOUNCE_MS - 1);
    expect(onVariablesChange).not.toHaveBeenCalled();
    expect(live()).toHaveTextContent('');
    pause(1);
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
    expect(onVariablesChange).toHaveBeenCalledWith({ ...defaults, search: 'te' });
    expect(live()).toHaveTextContent('Search filter applied');
    expect(FILTER_DEBOUNCE_MS).toBe(400);
    pause(5000);
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
  });

  it('applies at once on Enter, without submitting a form around the dashboard', () => {
    vi.useFakeTimers();
    const onSubmit = vi.fn();
    const onVariablesChange = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <Dashboard
          dashboard={dashboardWith()}
          widgetTypes={[echoType]}
          dataSources={[]}
          onVariablesChange={onVariablesChange}
        />
      </form>,
    );
    type(field('Search'), 'tea');
    // fireEvent returns false when the event's default was prevented.
    expect(enter(field('Search'))).toBe(false);
    expect(onVariablesChange).toHaveBeenCalledWith({ ...defaults, search: 'tea' });
    expect(onSubmit).not.toHaveBeenCalled();
    // The pending pause was used up by Enter.
    pause();
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
  });

  it('leaves other keys alone', () => {
    vi.useFakeTimers();
    const { onVariablesChange } = setup();
    type(field('Search'), 'tea');
    expect(fireEvent.keyDown(field('Search'), { key: 'Escape' })).toBe(true);
    expect(fireEvent.keyDown(field('Search'), { key: 'a' })).toBe(true);
    expect(onVariablesChange).not.toHaveBeenCalled();
    expect(field('Search')).toHaveValue('tea');
  });

  it('applies at once when focus leaves the field', () => {
    vi.useFakeTimers();
    const { onVariablesChange } = setup();
    type(field('Search'), 'tea');
    fireEvent.blur(field('Search'));
    expect(onVariablesChange).toHaveBeenCalledWith({ ...defaults, search: 'tea' });
    pause();
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
  });

  it('applies exactly what was typed, without trimming, and an empty string is a value', () => {
    vi.useFakeTimers();
    const { onVariablesChange } = setup();
    type(field('Search'), '  tea ');
    pause();
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, search: '  tea ' });
    type(field('Search'), '');
    pause();
    expect(onVariablesChange).toHaveBeenLastCalledWith(defaults);
    expect(field('Search')).not.toHaveAttribute('aria-invalid');
  });

  it('applies nothing in the middle of an IME composition', () => {
    vi.useFakeTimers();
    const { onVariablesChange } = setup();
    const input = field('Search');
    type(input, 'x');
    fireEvent.compositionStart(input);
    fireEvent.input(input, { target: { value: 'xに' }, isComposing: true });
    pause(5000);
    expect(input).toHaveValue('xに');
    // Enter picks a candidate while composing; it doesn't apply the filter.
    expect(fireEvent.keyDown(input, { key: 'Enter', isComposing: true })).toBe(true);
    expect(onVariablesChange).not.toHaveBeenCalled();
    fireEvent.input(input, { target: { value: 'x日本' }, isComposing: true });
    fireEvent.compositionEnd(input);
    pause(FILTER_DEBOUNCE_MS - 1);
    expect(onVariablesChange).not.toHaveBeenCalled();
    pause(1);
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
    expect(onVariablesChange).toHaveBeenCalledWith({ ...defaults, search: 'x日本' });
  });

  it('does nothing when the value comes back to what is already applied', () => {
    vi.useFakeTimers();
    const { onVariablesChange, live } = setup();
    type(field('Search'), 'tea');
    type(field('Search'), '');
    pause();
    enter(field('Search'));
    fireEvent.blur(field('Search'));
    expect(onVariablesChange).not.toHaveBeenCalled();
    expect(live()).toHaveTextContent('');
  });
});

describe('a number filter', () => {
  /** Makes the input look as it does in a browser holding text it can't read as a number. */
  const unreadable = (input: HTMLElement, bad = true) =>
    Object.defineProperty(input, 'validity', { value: { badInput: bad }, configurable: true });

  it('applies a number after the pause, on Enter and on blur', () => {
    vi.useFakeTimers();
    const { onVariablesChange } = setup();
    type(field('Floor'), '1.5');
    pause(FILTER_DEBOUNCE_MS - 1);
    expect(onVariablesChange).not.toHaveBeenCalled();
    pause(1);
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, floor: 1.5 });
    type(field('Floor'), '-2');
    expect(enter(field('Floor'))).toBe(false);
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, floor: -2 });
    type(field('Floor'), '0');
    fireEvent.blur(field('Floor'));
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, floor: 0 });
    expect(Object.keys(onVariablesChange.mock.lastCall![0])).toEqual([
      'search',
      'floor',
      'limit',
      'region',
      'period',
    ]);
  });

  it('keeps what was typed after applying it', () => {
    vi.useFakeTimers();
    const { onVariablesChange } = setup();
    type(field('Limit'), '20.50');
    pause();
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, limit: 20.5 });
    expect((field('Limit') as HTMLInputElement).value).toBe('20.50');
  });

  it('without a default, an empty field means no value', () => {
    vi.useFakeTimers();
    const { onVariablesChange } = setup({ initialVariables: { floor: 3 } });
    expect(field('Floor')).toHaveValue(3);
    type(field('Floor'), '');
    pause();
    expect(onVariablesChange).toHaveBeenCalledWith(defaults);
    expect(field('Floor')).not.toHaveAttribute('aria-invalid');
  });

  it('with a default, an empty field is an error and the last value stays', () => {
    vi.useFakeTimers();
    const { onVariablesChange, live } = setup();
    type(field('Limit'), '');
    expect(field('Limit')).not.toHaveAttribute('aria-invalid');
    pause();
    const input = field('Limit');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Required');
    expect(input).toHaveValue(null);
    expect(live()).toHaveTextContent('Limit: Required');
    expect(onVariablesChange).not.toHaveBeenCalled();
    // The message goes as soon as the draft is valid again, before the pause is over.
    type(input, '7');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText('Required')).not.toBeInTheDocument();
    expect(onVariablesChange).not.toHaveBeenCalled();
    pause();
    expect(onVariablesChange).toHaveBeenCalledWith({ ...defaults, limit: 7 });
  });

  it('refuses text the browser could not read as a number', () => {
    vi.useFakeTimers();
    const { onVariablesChange, live } = setup({ initialVariables: { floor: 3 } });
    const input = field('Floor');
    unreadable(input);
    // A browser reports '' for a number input holding "1e".
    type(input, '');
    enter(input);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a number');
    expect(live()).toHaveTextContent('Floor: Enter a number');
    expect(onVariablesChange).not.toHaveBeenCalled();
    // Showing the same error again isn't announced again.
    const spoken = live().firstChild;
    fireEvent.blur(input);
    expect(live().firstChild).toBe(spoken);

    // Deleting the text leaves the value at '' again, which only the input event reports.
    unreadable(input, false);
    fireEvent.input(input);
    expect(input).not.toHaveAttribute('aria-invalid');
    pause();
    expect(onVariablesChange).toHaveBeenCalledWith(defaults);
  });

  it('refuses a number too large to be finite', () => {
    vi.useFakeTimers();
    const { onVariablesChange } = setup();
    // A browser without number inputs hands over the text as it is; jsdom would empty it.
    Object.defineProperty(field('Floor'), 'value', { get: () => '1e999', configurable: true });
    fireEvent.input(field('Floor'));
    pause();
    expect(field('Floor')).toHaveAccessibleDescription('Enter a number');
    expect(onVariablesChange).not.toHaveBeenCalled();
  });
});

describe('a select filter', () => {
  it('applies at once', async () => {
    const { onVariablesChange, live } = setup();
    await userEvent.selectOptions(field('Region'), 'south');
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
    expect(onVariablesChange).toHaveBeenCalledWith({ ...defaults, region: 'south' });
    expect(field('Region')).toHaveValue('south');
    expect(live()).toHaveTextContent('Region filter applied');
  });

  it('without a default, "Choose…" can be picked again and means no value', async () => {
    const { onVariablesChange, live } = setup();
    await userEvent.selectOptions(field('team'), 'b');
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, team: 'b' });
    expect(Object.keys(onVariablesChange.mock.lastCall![0])).toEqual([
      'search',
      'limit',
      'region',
      'team',
      'period',
    ]);
    expect(live()).toHaveTextContent('team filter applied');
    await userEvent.selectOptions(field('team'), '');
    expect(onVariablesChange).toHaveBeenLastCalledWith(defaults);
    expect(field('team')).toHaveValue('');
  });

  it('does nothing when the option already applied is picked', () => {
    const { onVariablesChange, live } = setup();
    fireEvent.change(field('Region'), { target: { value: 'north' } });
    expect(onVariablesChange).not.toHaveBeenCalled();
    expect(live()).toHaveTextContent('');
  });

  it('speaks again when the same filter is applied twice in a row', async () => {
    const { live } = setup();
    await userEvent.selectOptions(field('Region'), 'south');
    const first = live().firstChild;
    await userEvent.selectOptions(field('Region'), 'north');
    expect(live()).toHaveTextContent('Region filter applied');
    // The same words in a new node, which is what makes a screen reader say them again.
    expect(live().firstChild).not.toBe(first);
  });
});

describe('a date range filter', () => {
  const leave = (input: HTMLElement, to: Element | null = null) =>
    fireEvent.focusOut(input, { relatedTarget: to });

  it('applies once both ends are dates in order', () => {
    vi.useFakeTimers();
    const { onVariablesChange, live } = setup();
    type(field('Span, from'), '2026-01-01');
    pause();
    expect(onVariablesChange).not.toHaveBeenCalled();
    type(field('Span, to'), '2026-01-31');
    pause(FILTER_DEBOUNCE_MS - 1);
    expect(onVariablesChange).not.toHaveBeenCalled();
    pause(1);
    const span = { from: '2026-01-01', to: '2026-01-31' };
    expect(onVariablesChange).toHaveBeenCalledWith({ ...defaults, span });
    expect(live()).toHaveTextContent('Span filter applied');
    // One day is a range too, and Enter applies it at once.
    type(field('Span, to'), '2026-01-01');
    expect(enter(field('Span, to'))).toBe(false);
    expect(onVariablesChange).toHaveBeenLastCalledWith({
      ...defaults,
      span: { from: '2026-01-01', to: '2026-01-01' },
    });
  });

  it('applies when focus moves from one end to the other', () => {
    vi.useFakeTimers();
    const { onVariablesChange } = setup();
    type(field('Period, from'), '2026-11-15');
    leave(field('Period, from'), field('Period, to'));
    expect(onVariablesChange).toHaveBeenCalledWith({
      ...defaults,
      period: { from: '2026-11-15', to: '2026-11-30' },
    });
  });

  it('shows an error when the start is after the end, on both inputs', () => {
    vi.useFakeTimers();
    const { onVariablesChange, live } = setup();
    type(field('Period, from'), '2026-12-15');
    expect(field('Period, from')).not.toHaveAttribute('aria-invalid');
    pause();
    const message = 'The start date must be on or before the end date';
    for (const name of ['Period, from', 'Period, to']) {
      expect(field(name)).toHaveAttribute('aria-invalid', 'true');
      expect(field(name)).toHaveAccessibleDescription(message);
    }
    expect(live()).toHaveTextContent(`Period: ${message}`);
    expect(onVariablesChange).not.toHaveBeenCalled();
    type(field('Period, to'), '2026-12-31');
    expect(field('Period, from')).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    pause();
    expect(onVariablesChange).toHaveBeenCalledWith({
      ...defaults,
      period: { from: '2026-12-15', to: '2026-12-31' },
    });
  });

  it('says a half-filled range is incomplete only once focus has left both inputs', () => {
    vi.useFakeTimers();
    const { onVariablesChange, live } = setup();
    type(field('Span, from'), '2026-01-01');
    pause();
    enter(field('Span, from'));
    leave(field('Span, from'), field('Span, to'));
    expect(field('Span, from')).not.toHaveAttribute('aria-invalid');
    leave(field('Span, to'), field('Search'));
    const message = 'Choose both a start and an end date';
    expect(field('Span, to')).toHaveAccessibleDescription(message);
    expect(field('Span, from')).toHaveAttribute('aria-invalid', 'true');
    expect(live()).toHaveTextContent(`Span: ${message}`);
    expect(onVariablesChange).not.toHaveBeenCalled();
  });

  it('treats text that is not a real date as a missing end', () => {
    vi.useFakeTimers();
    const { onVariablesChange } = setup();
    // jsdom, like a browser, empties a date input given anything but YYYY-MM-DD.
    type(field('Period, to'), '2026-02-30');
    expect(field('Period, to')).toHaveValue('');
    pause();
    leave(field('Period, to'));
    expect(field('Period, to')).toHaveAccessibleDescription('Choose both a start and an end date');
    expect(onVariablesChange).not.toHaveBeenCalled();
  });

  it('without a default, emptying both ends means no value', () => {
    vi.useFakeTimers();
    const span = { from: '2026-01-01', to: '2026-01-31' };
    const { onVariablesChange } = setup({ initialVariables: { span } });
    expect(field('Span, to')).toHaveValue('2026-01-31');
    type(field('Span, from'), '');
    type(field('Span, to'), '');
    pause();
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
    expect(onVariablesChange).toHaveBeenCalledWith(defaults);
  });

  it('with a default, emptying both ends is an error once focus leaves', () => {
    vi.useFakeTimers();
    const { onVariablesChange, live } = setup();
    type(field('Period, from'), '');
    type(field('Period, to'), '');
    pause();
    expect(field('Period, to')).not.toHaveAttribute('aria-invalid');
    leave(field('Period, to'));
    expect(field('Period, from')).toHaveAccessibleDescription('Required');
    expect(live()).toHaveTextContent('Period: Required');
    expect(onVariablesChange).not.toHaveBeenCalled();
  });
});

describe('Reset filters', () => {
  it('cannot be pressed while every filter is at its default, but keeps focus', async () => {
    const { onVariablesChange, live } = setup();
    expect(reset()).toHaveAttribute('aria-disabled', 'true');
    expect(reset()).not.toBeDisabled();
    await userEvent.click(reset());
    expect(reset()).toHaveFocus();
    expect(onVariablesChange).not.toHaveBeenCalled();
    expect(live()).toHaveTextContent('');
  });

  it('puts every variable back to its declared default, not to initialVariables', async () => {
    const { onVariablesChange, live } = setup({
      initialVariables: { region: 'south', floor: 5, search: 'tea' },
    });
    expect(reset()).toHaveAttribute('aria-disabled', 'false');
    await userEvent.selectOptions(field('team'), 'a');
    onVariablesChange.mockClear();
    reset().focus();
    await userEvent.keyboard('{Enter}');
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
    expect(onVariablesChange).toHaveBeenCalledWith(defaults);
    expect(live()).toHaveTextContent('Filters reset');
    expect(field('Region')).toHaveValue('north');
    expect(field('Floor')).toHaveValue(null);
    expect(field('Search')).toHaveValue('');
    expect(field('team')).toHaveValue('');
    expect(reset()).toHaveFocus();
    expect(reset()).toHaveAttribute('aria-disabled', 'true');
    // Space works too, and now there is nothing left to reset.
    await userEvent.keyboard(' ');
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
  });

  it('clears drafts, errors and a change that was still waiting', () => {
    vi.useFakeTimers();
    const { onVariablesChange, live } = setup();
    type(field('Search'), 'tea');
    type(field('Limit'), '');
    pause(FILTER_DEBOUNCE_MS - 1);
    type(field('Period, from'), '2026-12-15');
    enter(field('Limit'));
    expect(field('Limit')).toHaveAttribute('aria-invalid', 'true');
    expect(reset()).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(reset());
    expect(field('Search')).toHaveValue('');
    expect(field('Limit')).toHaveValue(10);
    expect(field('Limit')).not.toHaveAttribute('aria-invalid');
    expect(field('Period, from')).toHaveValue('2026-11-01');
    expect(reset()).toHaveAttribute('aria-disabled', 'true');
    pause(5000);
    // Nothing that was applied has changed, so the host hears nothing and nothing is announced.
    expect(onVariablesChange).not.toHaveBeenCalled();
    expect(live()).not.toHaveTextContent('Filters reset');
  });

  it('is available while a draft is waiting or invalid', () => {
    vi.useFakeTimers();
    setup();
    type(field('Search'), 'tea');
    expect(reset()).toHaveAttribute('aria-disabled', 'false');
    type(field('Search'), '');
    expect(reset()).toHaveAttribute('aria-disabled', 'true');
    type(field('Span, from'), '2026-01-01');
    expect(reset()).toHaveAttribute('aria-disabled', 'false');
  });
});

describe('announcements', () => {
  it('are cleared by the next edit, so the same result is spoken again', () => {
    vi.useFakeTimers();
    const { live } = setup();
    type(field('Search'), 'a');
    pause();
    expect(live()).toHaveTextContent('Search filter applied');
    type(field('Search'), 'ab');
    expect(live()).toHaveTextContent('');
    pause();
    expect(live()).toHaveTextContent('Search filter applied');
    expect(live()).toHaveAttribute('aria-live', 'polite');
  });

  it('use the labels prop', () => {
    vi.useFakeTimers();
    const { live } = setup({
      labels: {
        filters: 'L-filters',
        resetFilters: 'L-reset',
        filtersReset: 'L-was-reset',
        filterApplied: (label) => `L-applied ${label}`,
        filterInvalid: (label, message) => `L-invalid ${label} ${message}`,
        filterChoose: 'L-choose',
        filterDateFrom: (label) => `L-from ${label}`,
        filterDateTo: (label) => `L-to ${label}`,
        filterDateSeparator: 'L-sep',
        filterDateOrder: 'L-order',
        filterDateIncomplete: 'L-incomplete',
        fieldRequired: 'L-required',
        notANumber: 'L-nan',
      },
    });
    const group = screen.getByRole('group', { name: 'L-filters' });
    expect(within(group).getAllByText('L-sep')).toHaveLength(2);
    expect(within(group).getByRole('option', { name: 'L-choose' })).toBeInTheDocument();
    type(screen.getByLabelText('Search'), 'a');
    pause();
    expect(live()).toHaveTextContent('L-applied Search');
    type(screen.getByLabelText('Limit'), '');
    pause();
    expect(live()).toHaveTextContent('L-invalid Limit L-required');
    type(screen.getByLabelText('L-from Period'), '2026-12-15');
    pause();
    expect(screen.getByLabelText('L-to Period')).toHaveAccessibleDescription('L-order');
    type(screen.getByLabelText('L-from Span'), '2026-01-01');
    fireEvent.focusOut(screen.getByLabelText('L-from Span'));
    expect(screen.getByLabelText('L-to Span')).toHaveAccessibleDescription('L-incomplete');
    fireEvent.click(screen.getByRole('button', { name: 'L-reset' }));
    expect(live()).toHaveTextContent('L-was-reset');
  });
});

describe('initialVariables', () => {
  it('wins over the declared default, one variable at a time, and is not reported', async () => {
    const { onVariablesChange, query } = setup({
      initialVariables: {
        region: 'south',
        search: 'tea',
        period: { from: '2026-01-01', to: '2026-01-02' },
      },
    });
    expect(field('Region')).toHaveValue('south');
    expect(field('Search')).toHaveValue('tea');
    expect(field('Period, from')).toHaveValue('2026-01-01');
    expect(field('Limit')).toHaveValue(10);
    expect(await screen.findByText('region="south"')).toBeInTheDocument();
    expect(await screen.findByText('q="tea"')).toBeInTheDocument();
    // The defaults were never queried.
    expect(query.mock.calls.map(([params]) => params)).not.toContainEqual({ region: 'north' });
    expect(onVariablesChange).not.toHaveBeenCalled();
  });

  it('ignores values that do not fit and names that are not declared, without complaint', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { onVariablesChange } = setup({
      initialVariables: {
        region: 'west',
        limit: '5',
        floor: 'low',
        search: 7,
        period: { from: '2026-12-31', to: '2026-12-01' },
        span: { from: '2026-01-01' },
        plan: 'team',
      } as never,
    });
    expect(field('Region')).toHaveValue('north');
    expect(field('Limit')).toHaveValue(10);
    expect(field('Floor')).toHaveValue(null);
    expect(field('Search')).toHaveValue('');
    expect(field('Period, from')).toHaveValue('2026-11-01');
    expect(field('Span, from')).toHaveValue('');
    for (const name of ['Region', 'Limit', 'Floor', 'Search', 'Period, from']) {
      expect(field(name)).not.toHaveAttribute('aria-invalid');
    }
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    // What was ignored never reaches the host either.
    await userEvent.selectOptions(field('team'), 'a');
    expect(onVariablesChange).toHaveBeenCalledWith({ ...defaults, team: 'a' });
    error.mockRestore();
    warn.mockRestore();
  });

  it('takes whatever JSON.parse returned', () => {
    for (const initialVariables of [null, 'region=south', 5, ['south'], true]) {
      const view = setup({ initialVariables: initialVariables as never });
      expect(field('Region')).toHaveValue('north');
      view.unmount();
    }
  });

  it('gives a variable named like an Object.prototype member its default', async () => {
    const { onVariablesChange } = setup(
      { initialVariables: {} },
      dashboardWith([
        { name: 'constructor', type: 'text', label: 'Constructor' },
        { name: 'valueOf', type: 'number', label: 'Value of' },
        { name: 'toString', type: 'select', label: 'To string', options: [{ value: 'a' }] },
      ]),
    );
    expect(field('Constructor')).toHaveValue('');
    expect(field('Value of')).toHaveValue(null);
    expect(field('To string')).toHaveValue('');
    await userEvent.selectOptions(field('To string'), 'a');
    const reported = onVariablesChange.mock.lastCall![0] as Record<string, unknown>;
    expect(reported).toEqual({ constructor: '', toString: 'a' });
    expect(Object.hasOwn(reported, 'constructor')).toBe(true);
    await userEvent.type(field('Constructor'), 'x{Enter}');
    expect(onVariablesChange).toHaveBeenLastCalledWith({ constructor: 'x', toString: 'a' });
  });

  it('is read once: changing the prop later does nothing', () => {
    const { rerender, onVariablesChange } = setup({ initialVariables: { region: 'south' } });
    rerender({ initialVariables: { region: 'north', search: 'later' } });
    expect(field('Region')).toHaveValue('south');
    expect(field('Search')).toHaveValue('');
    expect(onVariablesChange).not.toHaveBeenCalled();
  });

  it('still applies to a variable the dashboard declares later', () => {
    const { rerender, onVariablesChange } = setup(
      { initialVariables: { team: 'b', region: 'south' } },
      dashboardWith(variables.filter((variable) => variable.name !== 'team')),
    );
    expect(within(bar()).queryByLabelText('team')).not.toBeInTheDocument();
    rerender({ dashboard: dashboardWith() });
    expect(field('team')).toHaveValue('b');
    expect(field('Region')).toHaveValue('south');
    expect(onVariablesChange).not.toHaveBeenCalled();
  });

  it('round-trips: what onVariablesChange reports reproduces the same filters', async () => {
    const first = setup();
    await userEvent.selectOptions(field('Region'), 'south');
    await userEvent.selectOptions(field('team'), 'b');
    await userEvent.type(field('Floor'), '2.5{Enter}');
    await userEvent.type(field('Search'), ' tea{Enter}');
    const reported = first.onVariablesChange.mock.lastCall![0] as Record<string, never>;
    const saved = JSON.parse(JSON.stringify(reported)) as Record<string, never>;
    expect(saved).toEqual(reported);
    first.unmount();

    const second = setup({ initialVariables: saved });
    expect(field('Region')).toHaveValue('south');
    expect(field('team')).toHaveValue('b');
    expect(field('Floor')).toHaveValue(2.5);
    expect(field('Search')).toHaveValue(' tea');
    // Changing one thing reports the rest exactly as it was.
    await userEvent.selectOptions(field('team'), 'a');
    expect(second.onVariablesChange).toHaveBeenCalledWith({ ...reported, team: 'a' });
  });
});

describe('onVariablesChange', () => {
  it('gets a new plain object each time, which the host may change', async () => {
    const { onVariablesChange } = setup();
    await userEvent.selectOptions(field('Region'), 'south');
    const first = onVariablesChange.mock.lastCall![0] as Record<string, unknown>;
    expect(Object.getPrototypeOf(first)).toBe(Object.prototype);
    (first.period as { from: string }).from = 'changed by the host';
    first.region = 'changed by the host';
    await userEvent.selectOptions(field('team'), 'a');
    const second = onVariablesChange.mock.lastCall![0] as Record<string, unknown>;
    expect(second).not.toBe(first);
    expect(second).toEqual({ ...defaults, region: 'south', team: 'a' });
    expect(field('Period, from')).toHaveValue('2026-11-01');
  });

  it('calls the newest callback, so an inline function works', () => {
    vi.useFakeTimers();
    const later = vi.fn();
    const { rerender, onVariablesChange } = setup();
    type(field('Search'), 'tea');
    rerender({ onVariablesChange: later });
    pause();
    expect(onVariablesChange).not.toHaveBeenCalled();
    expect(later).toHaveBeenCalledTimes(1);
  });

  it('is optional', () => {
    setup({ onVariablesChange: undefined });
    fireEvent.change(field('Region'), { target: { value: 'south' } });
    expect(field('Region')).toHaveValue('south');
  });

  it('fires once per change under StrictMode', () => {
    vi.useFakeTimers();
    const onVariablesChange = vi.fn();
    render(
      <StrictMode>
        <Dashboard
          dashboard={dashboardWith()}
          widgetTypes={[echoType]}
          dataSources={[]}
          onVariablesChange={onVariablesChange}
        />
      </StrictMode>,
    );
    type(field('Search'), 'tea');
    pause();
    fireEvent.change(field('Region'), { target: { value: 'south' } });
    fireEvent.click(reset());
    expect(onVariablesChange).toHaveBeenCalledTimes(3);
  });

  it('never fires after the dashboard is unmounted', () => {
    vi.useFakeTimers();
    const { onVariablesChange, unmount } = setup();
    type(field('Search'), 'tea');
    unmount();
    pause(5000);
    expect(onVariablesChange).not.toHaveBeenCalled();
  });

  it('is not called when the dashboard prop changes; a value that no longer fits falls back', async () => {
    const { rerender, onVariablesChange } = setup();
    await userEvent.selectOptions(field('Region'), 'south');
    await userEvent.selectOptions(field('team'), 'b');
    onVariablesChange.mockClear();
    const changed = variables.map((variable): DashboardVariable =>
      variable.name === 'region'
        ? {
            ...variable,
            type: 'select',
            default: 'east',
            options: [{ value: 'east' }, { value: 'north' }],
          }
        : variable,
    );
    rerender({ dashboard: dashboardWith(changed) });
    // "south" is gone, so Region is at its new default; team still fits and is kept.
    expect(field('Region')).toHaveValue('east');
    expect(field('team')).toHaveValue('b');
    expect(onVariablesChange).not.toHaveBeenCalled();
    expect(await screen.findByText('region="east"')).toBeInTheDocument();
  });

  it('drops a draft whose value was changed from outside the field', () => {
    vi.useFakeTimers();
    const { rerender, onVariablesChange } = setup({ initialVariables: { limit: 5 } });
    type(field('Limit'), '');
    pause();
    expect(field('Limit')).toHaveAttribute('aria-invalid', 'true');
    // A draft in another field is none of this change's business.
    type(field('Search'), 'tea');
    const changed = variables.map((variable): DashboardVariable =>
      variable.name === 'limit'
        ? {
            name: 'limit',
            type: 'select',
            label: 'Limit',
            default: 'low',
            options: [{ value: 'low' }],
          }
        : variable,
    );
    rerender({ dashboard: dashboardWith(changed) });
    expect(field('Limit')).toHaveValue('low');
    expect(field('Limit')).not.toHaveAttribute('aria-invalid');
    expect(field('Search')).toHaveValue('tea');
    pause();
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
  });
});

describe('filters and tiles', () => {
  it('refetches the tiles bound to the changed variable and no others', async () => {
    const { query } = setup();
    expect(await screen.findByText('region="north"')).toBeInTheDocument();
    expect(await screen.findByText('q=""')).toBeInTheDocument();
    expect(await screen.findByText('x=1')).toBeInTheDocument();
    expect(query).toHaveBeenCalledTimes(3);
    await userEvent.selectOptions(field('Region'), 'south');
    expect(await screen.findByText('region="south"')).toBeInTheDocument();
    expect(query).toHaveBeenCalledTimes(4);
    expect(query).toHaveBeenLastCalledWith({ region: 'south' }, expect.anything());
  });

  it('keeps showing the old data, marked busy, while the new data loads', async () => {
    let release = () => {};
    const slow = defineDataSource({
      id: 'echo',
      name: 'Echo',
      returns: 'scalar',
      query: async ({ region }: { region?: string }) => {
        if (region === 'south') await new Promise<void>((resolve) => (release = resolve));
        return { value: `region=${region}` };
      },
    });
    setup({ dataSources: [slow] });
    const tile = screen.getByRole('article', { name: 'By region' });
    expect(tile).toHaveTextContent('Loading');
    expect(await within(tile).findByText('region=north')).toBeInTheDocument();
    await userEvent.selectOptions(field('Region'), 'south');
    expect(within(tile).getByText('region=north')).toBeInTheDocument();
    expect(tile).not.toHaveTextContent('Loading');
    expect(tile.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(within(tile).getByRole('button', { name: 'Refresh' })).toBeDisabled();
    // The filter bar is never disabled while tiles load.
    expect(field('Region')).not.toBeDisabled();
    release();
    expect(await within(tile).findByText('region=south')).toBeInTheDocument();
    expect(tile.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('a tile whose variable lost its value waits, and loads again when it has one', async () => {
    const dashboard = dashboardWith();
    dashboard.widgets = [widget('team', 'By team', { team: bindVariable('team') })];
    dashboard.layout = { lg: [{ i: 'team', x: 0, y: 0, w: 4, h: 2 }] };
    setup({}, dashboard);
    expect(screen.getByText('Waiting for team')).toBeInTheDocument();
    await userEvent.selectOptions(field('team'), 'a');
    expect(await screen.findByText('team="a"')).toBeInTheDocument();
    await userEvent.selectOptions(field('team'), '');
    expect(screen.getByText('Waiting for team')).toBeInTheDocument();
  });
});

describe('the filter bar in edit mode', () => {
  it('works while editing, and a filter change is not an edit', async () => {
    const onChange = vi.fn();
    const onSave = vi.fn();
    const { onVariablesChange } = setup({ onChange, onSave });
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await userEvent.selectOptions(field('Region'), 'south');
    expect(onVariablesChange).toHaveBeenCalledWith({ ...defaults, region: 'south' });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(await screen.findByText('region="south"')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    // Filter values are not part of what is saved: the default is still the declared one.
    expect(onSave.mock.lastCall![0].variables).toEqual(variables);
    await screen.findByRole('button', { name: 'Edit' });
    expect(field('Region')).toHaveValue('south');
  });

  it('keeps the values through Cancel', async () => {
    setup({ initialVariables: { team: 'b' } });
    await userEvent.selectOptions(field('Region'), 'south');
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(field('Region')).toHaveValue('south');
    await userEvent.click(await screen.findByRole('button', { name: 'Remove By region' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(field('Region')).toHaveValue('south');
    expect(field('team')).toHaveValue('b');
  });

  it('leaves Ctrl+Z in a filter field to the browser', async () => {
    const onChange = vi.fn();
    setup({ onChange, defaultMode: 'edit' });
    await userEvent.click(await screen.findByRole('button', { name: 'Remove By region' }));
    onChange.mockClear();
    field('Search').focus();
    await userEvent.keyboard('{Control>}z{/Control}');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('article', { name: 'By region' })).not.toBeInTheDocument();
  });

  it('does not repeat an edit announcement after leaving edit mode', async () => {
    const { live } = setup({ defaultMode: 'edit' });
    await userEvent.click(await screen.findByRole('button', { name: 'Remove By region' }));
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(live()).toHaveTextContent('Change undone');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(live()).toHaveTextContent('');
    await userEvent.selectOptions(field('Region'), 'south');
    expect(live()).toHaveTextContent('Region filter applied');
  });
});
