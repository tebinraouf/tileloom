import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import fc from 'fast-check';
import * as z from 'zod';
import { describeFields, type FormField } from '@tileloom/core/forms';
import { FieldInput } from './FieldInput';

const text: FormField = { key: 'name', label: 'Name', kind: 'text', required: true };

function control(field: FormField, value = ''): HTMLInputElement {
  const { container, unmount } = render(
    <FieldInput field={field} value={value} onChange={() => {}} />,
  );
  const input = container.querySelector('input')!;
  unmount();
  return input;
}

describe("the built-in input's type", () => {
  it('follows the format Zod gives a string schema: email, url and date', () => {
    const { fields } = describeFields(
      z.object({
        email: z.email(),
        checked: z.string().email(),
        site: z.url(),
        secure: z.httpUrl(),
        due: z.iso.date(),
        at: z.iso.datetime(),
        time: z.iso.time(),
        plain: z.string(),
      }),
    );
    const seen = Object.fromEntries(
      fields.map((field) => {
        const input = control(field);
        return [field.key, [input.type, input.getAttribute('dir')]];
      }),
    );
    expect(seen).toEqual({
      email: ['email', 'ltr'],
      checked: ['email', 'ltr'],
      site: ['url', 'ltr'],
      secure: ['url', 'ltr'],
      due: ['date', null],
      // datetime-local and time inputs give values these schemas refuse, so they stay text.
      at: ['text', null],
      time: ['text', null],
      plain: ['text', null],
    });
  });

  it('follows a format from meta, and stays text for one it does not map', () => {
    for (const [format, type] of [
      ['email', 'email'],
      ['url', 'url'],
      ['date', 'date'],
      ['time', 'text'],
      ['datetime', 'text'],
      ['color', 'text'],
      ['password', 'text'],
      ['tel', 'text'],
      ['made-up', 'text'],
    ]) {
      const input = control({ ...text, format });
      expect([format, input.type]).toEqual([format, type]);
    }
  });

  it('stays number for a number field with the format date', () => {
    const input = control({
      key: 'n',
      label: 'Count',
      kind: 'number',
      required: false,
      integer: true,
      format: 'date',
    });
    expect(input.type).toBe('number');
    expect(input).not.toHaveAttribute('dir');
  });

  it('is text with no dir for any format but email, url and date', () => {
    fc.assert(
      fc.property(fc.option(fc.string(), { nil: undefined }), (format) => {
        const input = control({ ...text, ...(format !== undefined && { format }) });
        const native = format === 'email' || format === 'url' || format === 'date';
        expect(input.type).toBe(native ? format : 'text');
        expect(input.getAttribute('dir')).toBe(
          format === 'email' || format === 'url' ? 'ltr' : null,
        );
      }),
      { numRuns: 50 },
    );
  });
});

describe('a date input', () => {
  it('stores the value as yyyy-mm-dd, and an empty box as an empty string', () => {
    const stored: string[] = [];
    function Held() {
      const [value, setValue] = useState('2026-12-24');
      return (
        <FieldInput
          field={{ ...text, label: 'Due', format: 'date' }}
          value={value}
          onChange={(next) => {
            stored.push(next);
            setValue(next);
          }}
        />
      );
    }
    render(<Held />);
    const input = screen.getByLabelText('Due');
    expect(input).toHaveAttribute('type', 'date');
    expect(input).toHaveValue('2026-12-24');
    fireEvent.change(input, { target: { value: '2027-01-31' } });
    expect(input).toHaveValue('2027-01-31');
    fireEvent.change(input, { target: { value: '' } });
    expect(stored).toEqual(['2027-01-31', '']);
  });

  it('shows a stored value that is not a date as an empty box', () => {
    expect(control({ ...text, format: 'date' }, '24/12/2026').value).toBe('');
  });
});
