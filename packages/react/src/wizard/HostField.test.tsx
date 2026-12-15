import { useState, type ReactElement } from 'react';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fc from 'fast-check';
import type { FormField } from '@tileloom/core/forms';
import type { InputComponent, InputComponents, InputProps } from '../input-components';
import { AnyInput, hostInputs, NumberInput, Radios, Switch, TextInput } from '../test/host-inputs';
import { FieldInput } from './FieldInput';
import HostField, { fromHostValue, toHostValue } from './HostField';

afterEach(() => vi.restoreAllMocks());

const text: FormField = { key: 'name', label: 'Name', kind: 'text', required: true };
const number: FormField = {
  key: 'n',
  label: 'Count',
  kind: 'number',
  required: false,
  integer: false,
};
const boolean: FormField = { key: 'on', label: 'On', kind: 'boolean', required: false };
const select: FormField = {
  key: 'size',
  label: 'Size',
  kind: 'select',
  required: false,
  choices: ['s', 'm', 3, true],
};

const choice = fc.oneof(fc.string(), fc.double({ noNaN: true }), fc.boolean());
const fields: fc.Arbitrary<FormField> = fc.oneof(
  fc.constantFrom(text, number, boolean),
  // Choices whose text differs, as a select's options must. A blank one reads as no choice
  // everywhere in the form, the built-in select included.
  fc
    .uniqueArray(
      choice.filter((value) => String(value).trim() !== ''),
      { minLength: 1, maxLength: 5, selector: String },
    )
    .map((choices): FormField => ({ ...select, choices })),
);

/** A field as the form tile and the wizard render it, holding the string value like they do. */
function Held({
  field,
  as,
  start = '',
  error,
  map = hostInputs,
  onStore,
}: {
  field: FormField;
  as: unknown;
  start?: string;
  error?: string;
  map?: object;
  onStore?: (value: string) => void;
}) {
  const [value, setValue] = useState(start);
  const props = {
    field,
    value,
    error,
    onChange: (next: string) => {
      onStore?.(next);
      setValue(next);
    },
  };
  return (
    <HostField
      {...props}
      as={as as InputComponent}
      map={map}
      fallback={<FieldInput {...props} />}
    />
  );
}

describe('the value given to a host component', () => {
  it('is typed by field kind', () => {
    expect(toHostValue(text, '')).toBe('');
    expect(toHostValue(text, ' a ')).toBe(' a ');
    expect(toHostValue(number, '')).toBeNull();
    expect(toHostValue(number, '  ')).toBeNull();
    expect(toHostValue(number, '4.5')).toBe(4.5);
    expect(toHostValue(number, 'abc')).toBeNull();
    expect(toHostValue(number, 'NaN')).toBeNull();
    expect(toHostValue(boolean, 'true')).toBe(true);
    expect(toHostValue(boolean, 'false')).toBe(false);
    expect(toHostValue(boolean, '')).toBe(false);
    expect(toHostValue(select, 's')).toBe('s');
    // The choice itself, not its text.
    expect(toHostValue(select, '3')).toBe(3);
    expect(toHostValue(select, 'true')).toBe(true);
    expect(toHostValue(select, '')).toBeNull();
    expect(toHostValue(select, 'xl')).toBeNull();
    expect(toHostValue({ ...select, choices: ['', 'a'] }, '')).toBeNull();
  });

  it('is stored as a string, or refused when it has the wrong type', () => {
    expect(fromHostValue(text, 'a')).toBe('a');
    expect(fromHostValue(text, null)).toBeUndefined();
    expect(fromHostValue(text, 1)).toBeUndefined();
    expect(fromHostValue(text, { target: { value: 'a' } })).toBeUndefined();
    expect(fromHostValue(number, 4.5)).toBe('4.5');
    expect(fromHostValue(number, null)).toBe('');
    expect(fromHostValue(number, '4')).toBeUndefined();
    // `checkValue` then says "Enter a number".
    expect(fromHostValue(number, Number.NaN)).toBe('NaN');
    expect(fromHostValue(boolean, true)).toBe('true');
    expect(fromHostValue(boolean, false)).toBe('false');
    expect(fromHostValue(boolean, null)).toBeUndefined();
    expect(fromHostValue(boolean, 'true')).toBeUndefined();
    expect(fromHostValue(select, 3)).toBe('3');
    expect(fromHostValue(select, true)).toBe('true');
    expect(fromHostValue(select, null)).toBe('');
    // Not one of the choices, though its text is.
    expect(fromHostValue(select, '3')).toBeUndefined();
    expect(fromHostValue(select, 'xl')).toBeUndefined();
  });

  it('survives the round trip for every value a component may send', () => {
    const sent = fields.chain((field) =>
      fc.tuple(
        fc.constant(field),
        field.kind === 'text'
          ? fc.string()
          : field.kind === 'number'
            ? fc.oneof(fc.constant(null), fc.double({ noNaN: true }))
            : field.kind === 'boolean'
              ? fc.boolean()
              : fc.oneof(fc.constant(null), fc.constantFrom(...field.choices)),
      ),
    );
    fc.assert(
      fc.property(sent, ([field, value]) => {
        const stored = fromHostValue(field, value);
        expect(typeof stored).toBe('string');
        // A number field stores -0 as "0", the same number to a form. A select gives back its
        // own choice, which may be -0.
        const zero = field.kind === 'number' && Object.is(value, -0);
        expect(toHostValue(field, stored!)).toBe(zero ? 0 : value);
      }),
    );
  });

  it('never stores anything but a string of the right kind, whatever a component sends', () => {
    fc.assert(
      fc.property(fields, fc.anything({ withBigInt: true, withDate: true }), (field, value) => {
        const stored = fromHostValue(field, value);
        if (stored === undefined) return;
        expect(typeof stored).toBe('string');
        if (field.kind === 'text') expect(stored).toBe(value);
        if (field.kind === 'number') expect(value === null || typeof value === 'number').toBe(true);
        if (field.kind === 'boolean') expect(['true', 'false']).toContain(stored);
        if (field.kind === 'select') {
          expect(['', ...field.choices.map(String)]).toContain(stored);
        }
      }),
    );
  });

  it('gives a component a value of its field kind for any stored string', () => {
    fc.assert(
      fc.property(fields, fc.string(), (field, raw) => {
        const value = toHostValue(field, raw);
        if (field.kind === 'text') expect(value).toBe(raw);
        if (field.kind === 'number') {
          expect(value === null || (typeof value === 'number' && !Number.isNaN(value))).toBe(true);
        }
        if (field.kind === 'boolean') expect(typeof value).toBe('boolean');
        if (field.kind === 'select') expect([null, ...field.choices]).toContain(value);
      }),
    );
  });
});

describe('a field drawn by a host component', () => {
  it('names and describes the control, and tells it when it is invalid', () => {
    const seen: InputProps[] = [];
    const Spy = (props: InputProps<'text'>) => {
      seen.push(props);
      return <TextInput {...props} />;
    };
    const field: FormField = { ...text, description: 'As on the card.' };
    const { rerender } = render(<Held field={field} as={Spy} start="Ada" />);
    const input = screen.getByRole('textbox', { name: 'Name' });
    expect(input).toHaveAttribute('data-host', 'text');
    expect(input).toHaveValue('Ada');
    expect(input).toBeRequired();
    expect(input).toBeValid();
    expect(input).toHaveAccessibleDescription('As on the card.');
    expect(seen.at(-1)).toMatchObject({
      kind: 'text',
      field,
      invalid: false,
      disabled: false,
      readOnly: false,
    });
    expect(input.closest('[data-tl-invalid]')).toBeNull();

    rerender(<Held field={field} as={Spy} start="Ada" error="Too long" />);
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('As on the card. Too long');
    expect(seen.at(-1)).toMatchObject({ invalid: true });
    // The frame carries the control's id, which is how the form finds what to focus.
    expect(input.closest('[data-tl-invalid]')).toHaveAttribute('data-tl-invalid', input.id);
    // No alert role: the form announces errors itself.
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('converts values both ways for each kind', async () => {
    const user = userEvent.setup();
    const onStore = vi.fn();
    render(
      <>
        <Held field={number} as={NumberInput} start="2" onStore={onStore} />
        <Held field={boolean} as={Switch} start="false" onStore={onStore} />
        <Held field={select} as={Radios} start="3" onStore={onStore} />
      </>,
    );
    const count = screen.getByRole('textbox', { name: 'Count' });
    expect(count).toHaveValue('2');
    await user.type(count, '5');
    expect(onStore).toHaveBeenLastCalledWith('25');
    await user.clear(count);
    expect(onStore).toHaveBeenLastCalledWith('');

    const toggle = screen.getByRole('switch', { name: 'On' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(onStore).toHaveBeenLastCalledWith('true');
    expect(toggle).toBeChecked();

    // The radio group is named by the label; the number 3 is the checked choice, not "3".
    expect(screen.getByRole('radiogroup', { name: 'Size' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '3' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'true' }));
    expect(onStore).toHaveBeenLastCalledWith('true');
    await user.click(screen.getByRole('button', { name: 'None' }));
    expect(onStore).toHaveBeenLastCalledWith('');
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
  });

  it('ignores a value of the wrong type and says so once, in development', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onStore = vi.fn();
    // The classic mistake: the DOM event goes straight to onChange.
    const Careless = ({ value, onChange, controlProps }: InputProps<'text'>) => (
      <input {...controlProps} value={value} onChange={onChange as never} />
    );
    const Wrong = ({ onChange, controlProps }: InputProps<'select'>) => (
      <button {...controlProps} type="button" onClick={() => onChange('xl')} />
    );
    const map = {};
    render(
      <>
        <Held field={text} as={Careless} start="Ada" onStore={onStore} map={map} />
        <Held field={select} as={Wrong} start="s" onStore={onStore} map={map} />
      </>,
    );
    const input = screen.getByRole('textbox', { name: 'Name' });
    fireEvent.change(input, { target: { value: 'Ada L' } });
    fireEvent.change(input, { target: { value: 'Ada Lo' } });
    expect(onStore).not.toHaveBeenCalled();
    expect(input).toHaveValue('Ada');
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenLastCalledWith(
      'tileloom: the input component for "name" called onChange with object, but a text field takes a string. The change was ignored.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Size' }));
    expect(onStore).not.toHaveBeenCalled();
    expect(error).toHaveBeenLastCalledWith(
      'tileloom: the input component for "size" called onChange with string, but a select field takes one of its choices or null. The change was ignored.',
    );
  });

  it('never stores what a careless component sends, whatever it is', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Sends whatever is in the box when it gets focus.
    const box: { value?: unknown } = {};
    const Sender = ({ onChange, controlProps }: InputProps) => (
      <input
        {...controlProps}
        readOnly
        onFocus={() => (onChange as (value: unknown) => void)(box.value)}
      />
    );
    fc.assert(
      fc.property(
        fc.constantFrom(text, number, boolean, select),
        fc.oneof(fc.anything({ withBigInt: true }), fc.string()),
        (field, value) => {
          const onStore = vi.fn();
          const view = render(<Held field={field} as={Sender} onStore={onStore} />);
          try {
            box.value = value;
            fireEvent.focus(view.container.querySelector('input')!);
            if (field.kind === 'text' && typeof value === 'string') {
              expect(onStore).toHaveBeenCalledWith(value);
            }
            for (const [stored] of onStore.mock.calls as [unknown][]) {
              expect(typeof stored).toBe('string');
              expect(stored).not.toContain('[object');
            }
          } finally {
            view.unmount();
          }
        },
      ),
      { numRuns: 60 },
    );
  });

  it('moves focus to the control when its label is clicked', async () => {
    const user = userEvent.setup();
    // Not labelable, and the id is on an element that can't take focus.
    const Custom = ({ controlProps }: InputProps<'text'>) => (
      <div {...controlProps} role="group">
        <span tabIndex={0} data-testid="inner" />
      </div>
    );
    // Ignores controlProps altogether.
    const Bare = () => <input data-testid="bare" />;
    const Combo = ({ controlProps }: InputProps<'text'>) => (
      <div {...controlProps} role="combobox" tabIndex={0} aria-expanded={false} aria-controls="x" />
    );
    render(
      <>
        <Held field={text} as={Custom} />
        <Held field={{ ...text, label: 'Bare' }} as={Bare} />
        <Held field={{ ...text, label: 'Combo' }} as={Combo} />
      </>,
    );
    await user.click(screen.getByText('Name'));
    expect(screen.getByTestId('inner')).toHaveFocus();
    await user.click(screen.getByText('Bare'));
    expect(screen.getByTestId('bare')).toHaveFocus();
    await user.click(screen.getByText('Combo'));
    expect(screen.getByRole('combobox', { name: 'Combo' })).toHaveFocus();
  });

  it('gives the built-in input that stands in for a thrown component its native type', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = (): ReactElement => {
      throw new Error('no provider');
    };
    render(
      <>
        <Held
          field={{ ...text, key: 'due', label: 'Due', format: 'date' }}
          as={Broken}
          map={{}}
          start="2027-01-31"
        />
        <Held
          field={{ ...text, key: 'email', label: 'Email', format: 'email' }}
          as={Broken}
          map={{}}
        />
      </>,
    );
    expect(screen.getByLabelText('Due')).toHaveAttribute('type', 'date');
    expect(screen.getByLabelText('Due')).toHaveValue('2027-01-31');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute('type', 'email');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute('dir', 'ltr');
  });

  it('shows the built-in input, with the same value, when the component throws', async () => {
    const user = userEvent.setup();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onStore = vi.fn();
    const Broken = (): ReactElement => {
      throw new Error('no provider');
    };
    const view = render(
      <>
        <Held field={text} as={Broken} start="Ada" error="Too long" onStore={onStore} />
        <Held field={boolean} as={Switch} start="true" />
      </>,
    );
    const input = screen.getByRole('textbox', { name: 'Name' });
    expect(input).not.toHaveAttribute('data-host');
    expect(input).toHaveValue('Ada');
    expect(input).toHaveAccessibleDescription('Too long');
    // The built-in input is found by `aria-invalid`, so the frame mark is gone with the frame.
    expect(view.container.querySelector('[data-tl-invalid]')).toBeNull();
    await user.type(input, '!');
    expect(onStore).toHaveBeenLastCalledWith('Ada!');
    // The other field is untouched.
    expect(screen.getByRole('switch', { name: 'On' })).toBeChecked();
    const ours = error.mock.calls.filter(([first]) => String(first).startsWith('tileloom:'));
    expect(ours).toHaveLength(1);
    expect(ours[0]![0]).toBe(
      'tileloom: the input component for "name" threw while rendering. The built-in input is shown instead.',
    );
    expect(ours[0]![1]).toEqual(new Error('no provider'));

    // A different component, say after a fix and a hot reload, gets a fresh try.
    view.rerender(
      <>
        <Held field={text} as={TextInput} start="Ada" />
        <Held field={boolean} as={Switch} start="true" />
      </>,
    );
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveAttribute('data-host', 'text');
  });

  it('says which keys are not components or look misnamed, once per object', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const map = {
      text: TextInput,
      date: <TextInput {...({} as InputProps<'text'>)} />,
      color: 'ColorInput',
      checkbox: Switch,
      integer: NumberInput,
    } as unknown as InputComponents;
    const view = render(<Held field={text} as={TextInput} map={map} />);
    view.rerender(<Held field={{ ...text, label: 'Again' }} as={TextInput} map={map} />);
    expect(error.mock.calls.map(([message]) => message as string)).toEqual([
      'tileloom: inputComponents["date"] is not a component, so the built-in input is used. Pass the component itself (MyInput), not an element (<MyInput />).',
      'tileloom: inputComponents["color"] is not a component, so the built-in input is used. Pass the component itself (MyInput), not an element (<MyInput />).',
      'tileloom: inputComponents has a "checkbox" key, but no field type has that name. Field types are text, number, boolean and select. Did you mean "boolean"?',
      'tileloom: inputComponents has a "integer" key, but no field type has that name. Field types are text, number, boolean and select. Did you mean "number"?',
    ]);
  });

  it('says nothing about a key set to undefined', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const map: InputComponents = { text: TextInput, date: undefined };
    render(<Held field={text} as={TextInput} map={map} />);
    expect(error).not.toHaveBeenCalled();
  });

  it('says nothing about a key named after something every object inherits', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    // A computed key, so __proto__ is an own key and not the object's prototype.
    const map = {
      text: TextInput,
      constructor: TextInput,
      toString: TextInput,
      hasOwnProperty: TextInput,
      valueOf: TextInput,
      ['__proto__']: TextInput,
      checkbox: Switch,
    } as unknown as InputComponents;
    expect(Object.keys(map)).toContain('__proto__');
    render(<Held field={text} as={TextInput} map={map} />);
    expect(error.mock.calls.map(([m]) => m)).toEqual([
      'tileloom: inputComponents has a "checkbox" key, but no field type has that name. Field types are text, number, boolean and select. Did you mean "boolean"?',
    ]);
  });

  it('shows the built-in input for an element passed where a component belongs', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const element = <TextInput {...({} as InputProps<'text'>)} />;
    render(<Held field={text} as={element} start="Ada" map={{ text: element }} />);
    const input = screen.getByRole('textbox', { name: 'Name' });
    expect(input).not.toHaveAttribute('data-host');
    expect(input).toHaveValue('Ada');
  });

  it("tells the component its field's type, whatever the field", () => {
    const seen: InputProps[] = [];
    const Spy = (props: InputProps) => {
      seen.push(props);
      return <input {...props.controlProps} />;
    };
    fc.assert(
      fc.property(fields, (field) => {
        seen.length = 0;
        const view = render(<Held field={field} as={Spy} />);
        try {
          expect(seen.length).toBeGreaterThan(0);
          for (const props of seen) {
            expect(props.kind).toBe(field.kind);
            expect(props.kind).toBe(props.field.kind);
          }
        } finally {
          view.unmount();
        }
      }),
      { numRuns: 60 },
    );
  });

  it('takes a component written for every field type', () => {
    render(
      <>
        <Held field={text} as={AnyInput} start="Ada" />
        <Held field={number} as={AnyInput} start="4" />
      </>,
    );
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Ada');
    expect(screen.getByRole('status', { name: 'Count' })).toHaveTextContent('4');
  });
});

describe("the frame around a host component, next to FieldInput's", () => {
  // The markup is copied, not shared (decision 158), so this keeps the two from drifting apart.
  const Control = ({ controlProps }: InputProps) => <input {...controlProps} />;

  /** The frame's markup with the control taken out and the generated id made the same. */
  function frame(node: ReactElement, host: boolean): string {
    const { container, unmount } = render(node);
    const root = container.firstElementChild!;
    const control = root.querySelector('input, select')!;
    const { id } = control;
    if (host) {
      // What the host frame has on purpose and FieldInput's doesn't.
      const slot = control.parentElement!;
      expect(slot.className).toBe('tl:min-w-0');
      slot.replaceWith(control);
      const label = root.querySelector('label')!;
      expect(label.id).toBe(`${id}-label`);
      label.removeAttribute('id');
      root.removeAttribute('data-tl-invalid');
      root.querySelector('.tl\\:flex-wrap')?.classList.remove('tl:flex-wrap');
    }
    control.replaceWith(document.createElement('tl-control'));
    const html = root.outerHTML.replaceAll(id, 'ID');
    unmount();
    return html;
  }

  const variants: [string, FormField, string | undefined][] = [
    ['text', text, undefined],
    ['text with help and an error', { ...text, description: 'Help' }, 'Required'],
    ['email with an error', { ...text, format: 'email' }, 'Not an email'],
    ['date with help', { ...text, format: 'date', description: 'Help' }, undefined],
    ['number with help', { ...number, description: 'Help' }, undefined],
    ['checkbox with an error', boolean, 'Nope'],
    ['checkbox with help', { ...boolean, description: 'Help' }, undefined],
    ['select with an error', select, 'Required'],
  ];

  it.each(variants)('is the same for a %s', (_name, field, error) => {
    const props = { field, value: '', error, onChange: () => {} };
    const builtIn = frame(<FieldInput {...props} />, false);
    const hosted = frame(<HostField {...props} as={Control} map={{}} fallback={null} />, true);
    expect(hosted).toBe(builtIn);
    expect(hosted).toContain('<tl-control>');
  });

  it('gives the control the same ARIA attributes', () => {
    for (const [, field, error] of variants) {
      const props = { field, value: '', error, onChange: () => {} };
      const attributes = (node: ReactElement) => {
        const { container, unmount } = render(node);
        const control = container.querySelector('input, select')!;
        const found = ['aria-describedby', 'aria-invalid', 'aria-required'].map((name) =>
          control.getAttribute(name)?.replaceAll(control.id, 'ID'),
        );
        unmount();
        return found;
      };
      expect(attributes(<HostField {...props} as={Control} map={{}} fallback={null} />)).toEqual(
        attributes(<FieldInput {...props} />),
      );
    }
  });
});

describe('the types a host writes against', () => {
  it('take a component for one field type or for all, under any key, without casts', () => {
    const map: InputComponents = {
      text: TextInput,
      number: NumberInput,
      boolean: Switch,
      select: Radios,
      // Formats: a component for whichever field type the format sits on.
      date: TextInput,
      rating: NumberInput,
      radio: Radios,
      anything: AnyInput,
    };
    const all: InputComponents = { text: AnyInput, number: AnyInput };
    // @ts-expect-error A number component can't draw a text field.
    const wrong: InputComponents = { text: NumberInput };
    // @ts-expect-error Not a component.
    const element: InputComponents = { date: 'DateInput' };
    expect([map, all, wrong, element]).toHaveLength(4);

    expectTypeOf<InputProps<'text'>['value']>().toEqualTypeOf<string>();
    expectTypeOf<InputProps<'number'>['value']>().toEqualTypeOf<number | null>();
    expectTypeOf<InputProps<'boolean'>['onChange']>().toEqualTypeOf<(value: boolean) => void>();
    expectTypeOf<InputProps<'select'>['value']>().toEqualTypeOf<string | number | boolean | null>();
    expectTypeOf<InputProps<'select'>['field']['choices']>().toEqualTypeOf<
      readonly (string | number | boolean)[]
    >();
    // Without a field type the props are a union of the four.
    expectTypeOf<InputProps['value']>().toEqualTypeOf<string | number | boolean | null>();
    expectTypeOf<InputProps<'text'>>().toExtend<InputProps>();
  });

  it('narrow value and onChange on kind, without casts', () => {
    expectTypeOf<InputProps<'text'>['kind']>().toEqualTypeOf<'text' | undefined>();
    expectTypeOf<InputProps<'number'>['kind']>().toEqualTypeOf<'number' | undefined>();
    expectTypeOf<InputProps<'boolean'>['kind']>().toEqualTypeOf<'boolean' | undefined>();
    expectTypeOf<InputProps<'select'>['kind']>().toEqualTypeOf<'select' | undefined>();

    function Multi(props: InputProps) {
      switch (props.kind) {
        case 'text': {
          const value: string = props.value;
          props.onChange(value);
          break;
        }
        case 'number': {
          const value: number | null = props.value;
          props.onChange(value);
          break;
        }
        case 'boolean': {
          const value: boolean = props.value;
          props.onChange(!value);
          break;
        }
        case 'select': {
          const value: string | number | boolean | null = props.value;
          props.onChange(value);
          break;
        }
      }
      return null;
    }

    // Destructured, too.
    function TextOrNumber({ kind, value, onChange }: InputProps<'text' | 'number'>) {
      if (kind === 'text') {
        const text: string = value;
        onChange(text);
      }
      return null;
    }
    const map: InputComponents = { text: TextOrNumber, number: TextOrNumber, date: TextOrNumber };
    // @ts-expect-error A text-or-number component can't draw a checkbox.
    const wrong: InputComponents = { boolean: TextOrNumber };

    // Props built by hand, without kind, still type-check.
    const byHand: InputProps<'text'> = {
      field: text as Extract<FormField, { kind: 'text' }>,
      value: '',
      onChange: () => {},
      onBlur: () => {},
      controlProps: {
        id: 'x',
        'aria-labelledby': 'x-label',
        'aria-describedby': undefined,
        'aria-invalid': undefined,
        'aria-required': undefined,
      },
      invalid: false,
      disabled: false,
      readOnly: false,
    };
    expect([Multi, map, wrong, byHand]).toHaveLength(4);
  });
});
