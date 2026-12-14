import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import type { FormField } from '@tileloom/core/forms';
import { byText } from './Field';
import { fromHostValue, toHostValue } from './HostField';

// Edit filters hands a host's select component the texts people see and stores the value behind
// the one picked (decision 200). The texts come from the author's Choices and translated labels,
// so any string can turn up.

const texts = fc.uniqueArray(
  fc.string().filter((text) => text.trim() !== ''),
  { maxLength: 8 },
);

function setup(choices: string[], values: string[], value: string, required: boolean) {
  const onChange = vi.fn();
  const field: FormField = { key: 'value', label: 'Default', kind: 'select', choices, required };
  return { field, onChange, props: byText({ field, value, onChange }, values) };
}

describe('byText', () => {
  it('shows the text of the stored value and stores the value of the text picked', () => {
    fc.assert(
      fc.property(
        texts.chain((choices) =>
          fc.tuple(
            fc.constant(choices),
            fc.uniqueArray(fc.string(), {
              minLength: choices.length,
              maxLength: choices.length,
            }),
            fc.boolean(),
          ),
        ),
        ([choices, values, required]) => {
          choices.forEach((text, index) => {
            const { field, onChange, props } = setup(choices, values, values[index]!, required);
            expect(props!.value).toBe(text);
            // What the host component is given, and what it sends back, through HostField.
            const shown = toHostValue(field, props!.value);
            props!.onChange(fromHostValue(field, shown)!);
            expect(onChange).toHaveBeenCalledWith(values[index]);
          });
        },
      ),
    );
  });

  it('shows nothing for a value that has no text, and "none" clears only a field that may be empty', () => {
    fc.assert(
      fc.property(texts, fc.string(), fc.boolean(), (choices, value, required) => {
        fc.pre(!choices.includes(value));
        const { field, onChange, props } = setup(choices, choices, value, required);
        expect(toHostValue(field, props!.value)).toBeNull();
        props!.onChange(fromHostValue(field, null)!);
        expect(onChange.mock.calls).toEqual(required ? [] : [['']]);
      }),
    );
  });

  it('gives up when two texts are the same or one is blank', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string(), { maxLength: 8 }),
        fc.oneof(
          fc.string().map((text) => [text, text]),
          fc.stringMatching(/^\s*$/).map((text) => [text]),
        ),
        fc.nat(),
        (choices, bad, at) => {
          const all = [...choices];
          all.splice(at % (all.length + 1), 0, ...bad);
          expect(setup(all, all, '', false).props).toBeUndefined();
        },
      ),
    );
  });
});
