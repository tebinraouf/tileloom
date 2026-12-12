import { describe, expect, it } from 'vitest';
import type { FormField } from '@tileloom/core/forms';
import { defaultLabels } from '../labels';
import { checkValue, collect, initialValue, parseValue } from './form-values';
import { rawValue } from './raw-value';

const text: FormField = { key: 'name', label: 'name', kind: 'text', required: true };
const count: FormField = {
  key: 'count',
  label: 'count',
  kind: 'number',
  required: false,
  integer: true,
  min: 1,
  max: 9,
  defaultValue: 3,
};
const flag: FormField = { key: 'flag', label: 'flag', kind: 'boolean', required: false };
const size: FormField = {
  key: 'size',
  label: 'size',
  kind: 'select',
  required: true,
  choices: ['s', 2, true],
};

describe('form values', () => {
  it('starts from the schema default', () => {
    expect([text, count, flag, size].map(initialValue)).toEqual(['', '3', 'false', '']);
  });

  it('parses each kind back to its JSON value', () => {
    expect(parseValue(count, '4')).toBe(4);
    expect(parseValue(count, ' ')).toBeUndefined();
    expect(parseValue(flag, 'true')).toBe(true);
    expect(parseValue(size, '2')).toBe(2);
    expect(parseValue(size, 'true')).toBe(true);
    expect(parseValue(text, 'hi')).toBe('hi');
  });

  it('checks required fields and number bounds', () => {
    const check = (field: FormField, raw: string) => checkValue(field, raw, defaultLabels);
    expect(check(text, '')).toBe('Required');
    expect(check(count, '')).toBeUndefined();
    expect(check(count, 'x')).toBe('Enter a number');
    expect(check(count, '1.5')).toBe('Enter a whole number');
    expect(check(count, '0')).toBe('Must be at least 1');
    expect(check(count, '10')).toBe('Must be at most 9');
    expect(check(count, '9')).toBeUndefined();
    expect(check(flag, '')).toBeUndefined();
  });

  it('leaves empty optional values out so schema defaults apply', () => {
    expect(collect([text, count, flag], ['hi', '', 'false'])).toEqual({ name: 'hi', flag: false });
  });
});

describe('rawValue', () => {
  it('shows saved values as the strings their inputs use', () => {
    expect(rawValue(text, 'Ada')).toBe('Ada');
    expect(rawValue(count, 7)).toBe('7');
    expect(rawValue(flag, true)).toBe('true');
    expect(rawValue(size, 2)).toBe('2');
  });

  it('falls back to the starting value for missing or mismatched values', () => {
    expect(rawValue(count, undefined)).toBe('3');
    expect(rawValue(count, 'seven')).toBe('3');
    expect(rawValue(flag, { $ctx: 'x' })).toBe('false');
    expect(rawValue(size, '2')).toBe('');
  });
});
