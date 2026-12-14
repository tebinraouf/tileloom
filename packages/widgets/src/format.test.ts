import { describe, expect, it } from 'vitest';
import { changeFrom, formatDate, formatRatio, formatValue } from './format';

const en = { locale: 'en-US' };

describe('formatValue', () => {
  it('shows currency for a currency unit and appends other units', () => {
    expect(formatValue(61930, { ...en, unit: 'USD' })).toBe('$61,930.00');
    expect(formatValue(61930, { ...en, unit: 'USD', decimals: 0 })).toBe('$61,930');
    expect(formatValue(1200, { ...en, unit: 'visits' })).toBe('1,200 visits');
    expect(formatValue(1200, { ...en, unit: 'ABC' })).toBe('1,200 ABC');
    expect(formatValue(1200, en)).toBe('1,200');
  });

  it('follows an explicit format', () => {
    expect(formatValue(0.256, { ...en, format: 'percent', decimals: 1 })).toBe('25.6%');
    expect(formatValue(5, { ...en, format: 'currency', currency: 'EUR' })).toBe('€5.00');
    expect(formatValue(5, { ...en, format: 'currency' })).toBe('$5.00');
    expect(formatValue(5, { ...en, format: 'number', unit: 'USD' })).toBe('5 USD');
    expect(formatValue(1234567, { ...en, compact: true })).toBe('1.2M');
  });

  it('passes strings through and shows a dash for no value', () => {
    expect(formatValue('Healthy', en)).toBe('Healthy');
    expect(formatValue(null, en)).toBe('–');
    expect(formatValue(undefined, en)).toBe('–');
  });
});

describe('changeFrom', () => {
  it('works out the difference, ratio and direction', () => {
    expect(changeFrom(120, 100)).toEqual({ difference: 20, ratio: 0.2, direction: 'up' });
    expect(changeFrom(-50, -100)).toEqual({ difference: 50, ratio: 0.5, direction: 'up' });
    expect(changeFrom(80, 100)).toEqual({ difference: -20, ratio: -0.2, direction: 'down' });
    expect(changeFrom(5, 5)).toEqual({ difference: 0, ratio: 0, direction: 'flat' });
    expect(changeFrom(5, 0)).toEqual({ difference: 5, ratio: null, direction: 'up' });
  });

  it('needs two finite numbers', () => {
    expect(changeFrom(5, undefined)).toBeNull();
    expect(changeFrom('5', 4)).toBeNull();
    expect(changeFrom(Number.NaN, 4)).toBeNull();
  });
});

describe('formatRatio', () => {
  it('signs the percentage', () => {
    expect(formatRatio(0.125, 'en-US')).toBe('+12.5%');
    expect(formatRatio(-0.03, 'en-US')).toBe('-3%');
    expect(formatRatio(0, 'en-US')).toBe('0%');
  });

  // The KPI card isolates numbers with <bdi>, not with characters in these strings.
  it("adds no direction marks of its own; CLDR's are kept", () => {
    expect(formatRatio(0.074, 'en-US')).toBe('+7.4%');
    expect(formatValue(-1200, en)).toBe('-1,200');
    expect(formatRatio(0.074, 'he-IL')).toBe(
      new Intl.NumberFormat('he-IL', {
        style: 'percent',
        signDisplay: 'exceptZero',
        maximumFractionDigits: 1,
      }).format(0.074),
    );
    expect(formatValue(-1200, { locale: 'ar-EG' })).toBe(
      new Intl.NumberFormat('ar-EG').format(-1200),
    );
  });
});

describe('formatDate', () => {
  it('shows a midnight-UTC date as that calendar day in any time zone', () => {
    expect(formatDate(new Date('2026-01-01'), 'en-US')).toBe('Jan 1, 2026');
    expect(formatDate(new Date(Date.UTC(2026, 11, 31)), 'en-US')).toBe('Dec 31, 2026');
  });

  it('shows other moments with their time', () => {
    expect(formatDate(new Date(2026, 2, 2, 14, 30), 'en-US')).toBe('Mar 2, 2026, 2:30 PM');
  });
});
