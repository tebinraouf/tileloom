import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import fc from 'fast-check';
import { QueryClient } from '@tanstack/react-query';
import {
  defineDataSource,
  type Dashboard as DashboardJson,
  type DashboardVariable,
} from '@tileloom/core';
import { Dashboard, type DashboardProps } from './Dashboard';
import { FILTER_DEBOUNCE_MS } from './FilterBar';
import type { InputComponents, InputProps } from './input-components';
import { NumberInput, Radios, TextInput } from './test/host-inputs';
import { defineWidgetType } from './widget-type';

// The filter bar drawn with the host's input components (decision 191).

const echoType = defineWidgetType({
  type: 'echo',
  name: 'Echo',
  inputs: { primary: { shapes: ['scalar'] } },
  component: () => <p>echo</p>,
});
const source = defineDataSource({
  id: 'echo',
  name: 'Echo',
  returns: 'scalar',
  query: async () => ({ value: 1 }),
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
  {
    name: 'team',
    type: 'select',
    label: 'Team',
    options: [
      { value: 'a', label: 'Alpha' },
      { value: 'b', label: 'Beta' },
    ],
  },
  { name: 'span', type: 'dateRange', label: 'Span' },
];

const defaults = { search: '', limit: 10, region: 'north' };

/** The date component: a text box, so a test can type any string into it. */
function DateInput(props: InputProps<'text'>) {
  return <TextInput {...props} />;
}

const map: InputComponents = {
  text: TextInput,
  number: NumberInput,
  select: Radios,
  date: DateInput,
};

function dashboardWith(list: DashboardVariable[] = variables): DashboardJson {
  return { version: 2, title: 'Orders', variables: list, layout: { lg: [] }, widgets: [] };
}

function setup(props: Partial<DashboardProps> = {}, list = variables) {
  const onVariablesChange = vi.fn();
  const all: DashboardProps = {
    dashboard: dashboardWith(list),
    widgetTypes: [echoType],
    dataSources: [source],
    queryClient: new QueryClient(),
    inputComponents: map,
    onVariablesChange,
    ...props,
  };
  const view = render(<Dashboard {...all} />);
  const rerender = (next: Partial<DashboardProps>) =>
    view.rerender(<Dashboard {...all} {...next} />);
  const live = () => view.container.querySelector('[aria-live="polite"]')!;
  return { ...view, rerender, onVariablesChange, live };
}

const bar = () => screen.getByRole('group', { name: 'Filters' });
const field = (name: string) => within(bar()).getByLabelText(name);
/** Waits until the host's components have replaced the built-in fields. */
const drawn = () => waitFor(() => expect(field('Search')).toHaveAttribute('data-host'));
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const pause = (ms = FILTER_DEBOUNCE_MS) => act(() => vi.advanceTimersByTime(ms));
const enter = (input: HTMLElement) => fireEvent.keyDown(input, { key: 'Enter' });

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the filter bar with inputComponents', () => {
  it('draws each filter with the component for its type, named by its label', async () => {
    setup();
    await drawn();
    expect(field('Search')).toHaveAttribute('data-host', 'text');
    expect(field('Floor')).toHaveAttribute('data-host', 'number');
    expect(field('Limit')).toHaveValue('10');
    expect(field('Region')).toHaveAttribute('data-host', 'select');
    expect(field('Span, from')).toHaveAttribute('data-host', 'text');
    expect(field('Span, to')).toHaveAttribute('data-host', 'text');
    expect(screen.getByRole('group', { name: 'Span' })).toBeInTheDocument();
    // Fields stay direct children of the bar, which its narrow layout needs, with the widths of
    // the built-in fields.
    const widths = [...bar().children].map((child) => child.className.match(/tl:w-\d+/)?.[0]);
    expect(widths).toEqual([
      'tl:w-48',
      'tl:w-48',
      'tl:w-48',
      'tl:w-48',
      'tl:w-48',
      'tl:w-80',
      undefined,
    ]);
    for (const child of [...bar().children].slice(0, 5)) {
      expect(child.className).toContain('tl:[&>div>label]:truncate');
    }
  });

  it('passes the field description of the spec to each component', async () => {
    const seen: Record<string, InputProps> = {};
    const spy = (props: InputProps) => {
      seen[props.field.key] = props;
      return <input {...props.controlProps} data-host="spy" readOnly />;
    };
    setup({ inputComponents: { text: spy, number: spy, select: spy, date: spy } as never });
    await waitFor(() => expect(field('Search')).toHaveAttribute('data-host'));
    expect(seen.search!.field).toEqual({
      key: 'search',
      label: 'Search',
      kind: 'text',
      required: false,
    });
    expect(seen.limit!.field).toEqual({
      key: 'limit',
      label: 'Limit',
      kind: 'number',
      integer: false,
      required: true,
    });
    expect(seen.limit!.value).toBe(10);
    expect(seen.floor!.value).toBeNull();
    expect(seen.region!.field).toMatchObject({
      kind: 'select',
      choices: ['North', 'south'],
      required: true,
    });
    expect(seen.region!.value).toBe('North');
    expect(seen.team!.value).toBeNull();
    expect(seen['span.from']!.field).toEqual({
      key: 'span.from',
      label: 'Span, from',
      kind: 'text',
      format: 'date',
      required: false,
    });
    expect(seen['span.to']!.value).toBe('');
    // The field's type, never the format's name.
    expect(seen.search!.kind).toBe('text');
    expect(seen.limit!.kind).toBe('number');
    expect(seen.region!.kind).toBe('select');
    for (const end of ['span.from', 'span.to']) {
      expect(seen[end]).toMatchObject({ kind: 'text', field: { format: 'date' } });
    }
    for (const props of Object.values(seen)) {
      expect(props.disabled).toBe(false);
      expect(props.readOnly).toBe(false);
    }
  });

  it('stays live in edit mode', async () => {
    setup({ defaultMode: 'edit' });
    await drawn();
    expect(field('Search')).toBeEnabled();
    expect(field('Search')).not.toHaveAttribute('readonly');
  });

  it('keeps the built-in field for a type the map has no component for', async () => {
    setup({ inputComponents: { text: TextInput } });
    await drawn();
    expect(field('Floor')).not.toHaveAttribute('data-host');
    expect(field('Span, from')).toHaveAttribute('type', 'date');
  });

  it('never uses the text component for a date range', async () => {
    setup({ inputComponents: { text: TextInput } });
    await drawn();
    expect(field('Span, from')).not.toHaveAttribute('data-host');
  });

  it('ignores keys that are inherited, and values that are not components', async () => {
    const inherited = Object.create({ number: NumberInput }) as InputComponents;
    setup({ inputComponents: Object.assign(inherited, { text: TextInput, select: 'no' }) });
    await drawn();
    expect(field('Floor')).not.toHaveAttribute('data-host');
    expect(field('Region').tagName).toBe('SELECT');
  });
});

describe('taking inputComponents away', () => {
  it('brings the built-in fields back, and the host fields with the map again', async () => {
    const error = vi.spyOn(console, 'error');
    const { rerender, onVariablesChange } = setup();
    await drawn();
    type(field('Search'), 'tea');
    rerender({ inputComponents: undefined });
    expect(field('Search')).not.toHaveAttribute('data-host');
    expect(field('Region').tagName).toBe('SELECT');
    expect(field('Span, from')).toHaveAttribute('type', 'date');
    // The draft lives in the filter bar, so the built-in field shows it and applies it.
    expect(field('Search')).toHaveValue('tea');
    expect(enter(field('Search'))).toBe(false);
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, search: 'tea' });
    rerender({ inputComponents: map });
    await drawn();
    expect(field('Search')).toHaveValue('tea');
    expect(field('Span, to')).toHaveAttribute('data-host', 'text');
    expect(error).not.toHaveBeenCalled();
  });
});

describe('a text or number filter drawn by the host', () => {
  it('applies 400 ms after the last change, at once on Enter and when focus leaves', async () => {
    const { onVariablesChange, live } = setup();
    await drawn();
    vi.useFakeTimers();
    type(field('Search'), 'te');
    pause(FILTER_DEBOUNCE_MS - 1);
    expect(onVariablesChange).not.toHaveBeenCalled();
    pause(1);
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, search: 'te' });
    expect(live()).toHaveTextContent('Search filter applied');

    type(field('Search'), 'tea');
    expect(enter(field('Search'))).toBe(false);
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, search: 'tea' });

    type(field('Floor'), '3');
    fireEvent.blur(field('Floor'));
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, search: 'tea', floor: 3 });
    pause(5000);
    expect(onVariablesChange).toHaveBeenCalledTimes(3);
  });

  it('shows "Required" for a number with a default left empty, on the control', async () => {
    const { live } = setup();
    await drawn();
    type(field('Limit'), '');
    fireEvent.blur(field('Limit'));
    expect(field('Limit')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Limit')).toHaveAccessibleDescription('Required');
    expect(live()).toHaveTextContent('Limit: Required');
  });

  it('leaves Enter alone on a button, in an open popup, when prevented or in a portal', async () => {
    function WithButton(props: InputProps<'text'>) {
      return (
        <span>
          <TextInput {...props} />
          <button type="button">Step</button>
          <input aria-label="Open" aria-expanded="true" readOnly />
          <input aria-label="Prevented" onKeyDown={(event) => event.preventDefault()} readOnly />
          <input aria-label="Check" type="checkbox" />
        </span>
      );
    }
    const { onVariablesChange } = setup({ inputComponents: { text: WithButton } });
    await drawn();
    type(field('Search'), 'x');
    const inside = within(field('Search').closest('.tl\\:w-48')!);
    expect(enter(inside.getByRole('button', { name: 'Step' }))).toBe(true);
    expect(enter(inside.getByLabelText('Open'))).toBe(true);
    expect(enter(inside.getByLabelText('Prevented'))).toBe(false);
    expect(enter(inside.getByLabelText('Check'))).toBe(true);
    expect(fireEvent.keyDown(field('Search'), { key: 'Enter', isComposing: true })).toBe(true);
    expect(onVariablesChange).not.toHaveBeenCalled();
  });

  it('ignores a key press that React hands over from a portaled popup', async () => {
    const { createPortal } = await import('react-dom');
    function WithPopup(props: InputProps<'text'>) {
      return (
        <>
          <TextInput {...props} />
          {createPortal(<input aria-label="Popup search" readOnly />, document.body)}
        </>
      );
    }
    const { onVariablesChange } = setup({ inputComponents: { text: WithPopup } });
    await drawn();
    type(field('Search'), 'x');
    expect(enter(screen.getByLabelText('Popup search'))).toBe(true);
    expect(onVariablesChange).not.toHaveBeenCalled();
  });

  it('applies nothing during an IME composition, and schedules its end', async () => {
    const { onVariablesChange } = setup();
    await drawn();
    vi.useFakeTimers();
    act(() => field('Search').focus());
    fireEvent.compositionStart(field('Search'));
    type(field('Search'), 'に');
    expect(enter(field('Search'))).toBe(true);
    pause(5000);
    expect(onVariablesChange).not.toHaveBeenCalled();
    type(field('Search'), '日本');
    fireEvent.compositionEnd(field('Search'));
    pause();
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, search: '日本' });
  });

  it('is not stuck by a composition whose control went away before it ended', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail = false;
    function Flaky(props: InputProps<'text'>) {
      if (fail) throw new Error('boom');
      return <TextInput {...props} />;
    }
    const { onVariablesChange } = setup({ inputComponents: { ...map, text: Flaky } });
    await drawn();
    act(() => field('Search').focus());
    fireEvent.compositionStart(field('Search'));
    // The component throws mid-composition, so the end never comes.
    fail = true;
    type(field('Search'), 'に');
    await waitFor(() => expect(field('Search')).not.toHaveAttribute('data-host'));
    vi.useFakeTimers();
    // Another filter's host control still applies after the pause and on Enter. Leaving the
    // built-in Search field applies its draft.
    act(() => field('Floor').focus());
    const applied = { ...defaults, search: 'に' };
    expect(onVariablesChange).toHaveBeenLastCalledWith(applied);
    type(field('Floor'), '3');
    pause();
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...applied, floor: 3 });
    type(field('Floor'), '4');
    expect(enter(field('Floor'))).toBe(false);
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...applied, floor: 4 });
  });

  it('is put back by Reset filters, which keeps focus', async () => {
    const { onVariablesChange, live } = setup();
    await drawn();
    type(field('Search'), 'tea');
    enter(field('Search'));
    const reset = screen.getByRole('button', { name: 'Reset filters' });
    reset.focus();
    fireEvent.click(reset);
    expect(onVariablesChange).toHaveBeenLastCalledWith(defaults);
    expect(field('Search')).toHaveValue('');
    expect(reset).toHaveFocus();
    expect(live()).toHaveTextContent('Filters reset');
  });
});

describe('a dropdown filter drawn by the host', () => {
  it("shows the options' texts and applies the chosen option's value at once", async () => {
    const { onVariablesChange } = setup();
    await drawn();
    fireEvent.click(within(field('Team')).getByRole('radio', { name: 'Beta' }));
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, team: 'b' });
    expect(within(field('Team')).getByRole('radio', { name: 'Beta' })).toBeChecked();
    fireEvent.click(within(field('Region')).getByRole('radio', { name: 'south' }));
    expect(onVariablesChange).toHaveBeenLastCalledWith({ ...defaults, region: 'south', team: 'b' });
  });

  it('clears a filter without a default on null, and ignores null for one with a default', async () => {
    let clear = () => {};
    // Not a named component, so that it may keep the callback for the test.
    const clearable = (props: InputProps<'select'>) => {
      if (props.field.key === 'region') clear = () => props.onChange(null);
      return <Radios {...props} />;
    };
    const { onVariablesChange } = setup({ inputComponents: { ...map, select: clearable } });
    await drawn();
    fireEvent.click(within(field('Team')).getByRole('radio', { name: 'Alpha' }));
    fireEvent.click(within(field('Team')).getByRole('button', { name: 'None' }));
    expect(onVariablesChange).toHaveBeenLastCalledWith(defaults);
    onVariablesChange.mockClear();
    act(() => clear());
    expect(onVariablesChange).not.toHaveBeenCalled();
  });

  it('keeps the built-in dropdown when two options show the same text, and says so once', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const twins: DashboardVariable = {
      name: 'size',
      type: 'select',
      label: 'Size',
      options: [
        { value: 's', label: 'Small' },
        { value: 'small', label: 'Small' },
      ],
    };
    const { rerender } = setup({}, [variables[0]!, twins]);
    await drawn();
    expect(field('Size').tagName).toBe('SELECT');
    rerender({});
    expect(
      error.mock.calls.filter(([message]) => String(message).includes('the same text')),
    ).toEqual([
      [
        'tileloom: the "size" filter has two options that show the same text ("Small"), so it keeps the built-in dropdown.',
      ],
    ]);
  });

  it('keeps the built-in dropdown when an option shows blank text', async () => {
    setup({}, [
      variables[0]!,
      { name: 'size', type: 'select', label: 'Size', options: [{ value: 's', label: ' ' }] },
    ]);
    await drawn();
    expect(field('Size').tagName).toBe('SELECT');
  });
});

describe('a date range filter drawn by the host', () => {
  it('applies 400 ms after both dates are valid and in order', async () => {
    const { onVariablesChange } = setup();
    await drawn();
    vi.useFakeTimers();
    type(field('Span, from'), '2026-01-05');
    pause(5000);
    expect(onVariablesChange).not.toHaveBeenCalled();
    type(field('Span, to'), '2026-01-09');
    pause();
    expect(onVariablesChange).toHaveBeenLastCalledWith({
      ...defaults,
      span: { from: '2026-01-05', to: '2026-01-09' },
    });
  });

  it('shows a half-filled range as an error only once focus has left both ends', async () => {
    const { live } = setup();
    await drawn();
    vi.useFakeTimers();
    act(() => field('Span, from').focus());
    type(field('Span, from'), '2026-01-05');
    act(() => field('Span, to').focus());
    pause(0);
    expect(screen.queryByText('Choose both a start and an end date')).not.toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'Reset filters' }).focus());
    pause(0);
    const group = screen.getByRole('group', { name: 'Span' });
    // One message under the pair, visible; each end is described by its own hidden copy.
    expect(within(group).getAllByText('Choose both a start and an end date')).toHaveLength(3);
    expect(field('Span, from')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Span, to')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Span, to')).toHaveAccessibleDescription('Choose both a start and an end date');
    expect(live()).toHaveTextContent('Span: Choose both a start and an end date');
  });

  it('shows a reversed range as an error without waiting for focus to leave', async () => {
    setup();
    await drawn();
    vi.useFakeTimers();
    act(() => field('Span, to').focus());
    type(field('Span, from'), '2026-01-09');
    type(field('Span, to'), '2026-01-05');
    pause();
    expect(field('Span, to')).toHaveAccessibleDescription(
      'The start date must be on or before the end date',
    );
    expect(field('Span, to')).toHaveFocus();
  });

  it('applies at once when focus leaves a complete range', async () => {
    const { onVariablesChange } = setup();
    await drawn();
    vi.useFakeTimers();
    act(() => field('Span, from').focus());
    type(field('Span, from'), '2026-01-05');
    type(field('Span, to'), '2026-01-09');
    act(() => field('Search').focus());
    pause(0);
    expect(onVariablesChange).toHaveBeenCalledTimes(1);
  });

  it('says once when the date component sends something that is not a date', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    setup();
    await drawn();
    type(field('Span, from'), '05/01/2026');
    type(field('Span, from'), '06/01/2026');
    const messages = error.mock.calls.filter(([message]) => String(message).includes('YYYY-MM-DD'));
    expect(messages).toEqual([
      [
        `tileloom: the date component for "span" called onChange with "05/01/2026", but a date range filter takes dates as YYYY-MM-DD, or '' for none. The filter shows an error until both dates are valid.`,
      ],
    ]);
    expect(field('Span, from')).toHaveValue('06/01/2026');
  });
});

describe('a host component that throws', () => {
  function Broken(): never {
    throw new Error('needs a provider');
  }

  it('costs that filter its host control, keeps the draft and gives focus to the built-in field', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail = false;
    function Flaky(props: InputProps<'text'>) {
      if (fail && props.value === 'boom') throw new Error('boom');
      return <TextInput {...props} />;
    }
    const { rerender } = setup({ inputComponents: { ...map, text: Flaky } });
    await drawn();
    act(() => field('Search').focus());
    fail = true;
    type(field('Search'), 'boom');
    await waitFor(() => expect(field('Search')).not.toHaveAttribute('data-host'));
    expect(field('Search')).toHaveValue('boom');
    expect(field('Search')).toHaveFocus();
    expect(field('Floor')).toHaveAttribute('data-host', 'number');
    expect(error).toHaveBeenCalled();
    // A different component is tried again.
    fail = false;
    rerender({ inputComponents: { ...map, text: TextInput } });
    await drawn();
  });

  it('leaves focus alone when it left the field before the component threw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail = false;
    function Flaky(props: InputProps<'text'>) {
      if (fail) throw new Error('boom');
      return <TextInput {...props} />;
    }
    setup({ inputComponents: { ...map, text: Flaky } });
    await drawn();
    act(() => field('Search').focus());
    act(() => field('Search').blur());
    fail = true;
    // A change elsewhere renders the bar again, and the text component throws.
    type(field('Floor'), '3');
    await waitFor(() => expect(field('Search')).not.toHaveAttribute('data-host'));
    expect(document.activeElement).toBe(document.body);
  });

  it('falls back for both ends of a range, and leaves focus alone when it was elsewhere', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setup({ inputComponents: { ...map, date: Broken } });
    await drawn();
    const outside = screen.getByRole('button', { name: 'Reset filters' });
    await waitFor(() => expect(field('Span, from')).toHaveAttribute('type', 'date'));
    expect(field('Span, to')).toHaveAttribute('type', 'date');
    expect(outside).not.toHaveFocus();
    expect(document.activeElement).toBe(document.body);
  });
});

describe('the label mapping of a host dropdown', () => {
  // Option values and labels come from dashboard JSON, so any strings at all.
  const options = fc.uniqueArray(
    fc.record({
      value: fc.string({ minLength: 1 }),
      label: fc.option(fc.string(), { nil: undefined }),
    }),
    { minLength: 1, maxLength: 6, selector: (option) => option.value },
  );

  it('gives the component texts it can pick from, and maps each back to its value', async () => {
    const seen: { props?: InputProps<'select'> } = {};
    const spy = (props: InputProps<'select'>) => {
      seen.props = props;
      return <span {...props.controlProps} data-host="spy" />;
    };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await fc.assert(
      fc.asyncProperty(options, async (sample) => {
        const clean: { value: string; label?: string }[] = sample.map((option) =>
          option.label === undefined ? { value: option.value } : option,
        );
        const variable: DashboardVariable = {
          name: 'pick',
          type: 'select',
          label: 'Pick',
          options: clean,
        };
        seen.props = undefined;
        const { onVariablesChange, unmount } = setup(
          { inputComponents: { text: TextInput, select: spy } },
          [variables[0]!, variable],
        );
        try {
          await drawn();
          const texts = clean.map((option) => option.label ?? option.value);
          const usable =
            new Set(texts).size === texts.length && texts.every((text) => text.trim() !== '');
          if (!usable) {
            expect(seen.props).toBeUndefined();
            return;
          }
          expect(seen.props!.field.choices).toEqual(texts);
          for (const [index, text] of texts.entries()) {
            act(() => seen.props!.onChange(text));
            expect(onVariablesChange).toHaveBeenLastCalledWith({
              search: '',
              pick: clean[index]!.value,
            });
            expect(seen.props!.value).toBe(text);
          }
        } finally {
          unmount();
        }
      }),
      { numRuns: 25 },
    );
  });
});
