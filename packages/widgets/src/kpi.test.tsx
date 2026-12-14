import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import * as z4 from 'zod/v4/core';
import type { ScalarResult, ShapedResult, WidgetProps } from '@tileloom/react';
import { formatRatio, formatValue } from './format';
import { createKpiWidget, kpi, kpiOptionsSchema, type KpiOptions } from './kpi';

const scalar = (data: ScalarResult): ShapedResult[] => [{ shape: 'scalar', data }];
const options = (input: Partial<KpiOptions> = {}) => z4.parse(kpiOptionsSchema, input);

function renderKpi(
  data: Record<string, ShapedResult[]>,
  opts: Partial<KpiOptions> = {},
  widget = createKpiWidget({ locale: 'en-US' }),
) {
  const Component = widget.component;
  const props: WidgetProps<KpiOptions> = {
    widget: { id: 'k', type: 'kpi', queries: [] },
    data,
    options: options(opts),
    isRefreshing: false,
  };
  return render(<Component {...props} />);
}

describe('KPI card', () => {
  it('shows the value, its label and the change from the previous value', () => {
    renderKpi({
      value: scalar({ value: 1200, previous: 1000, label: 'Orders this week', unit: 'orders' }),
    });
    expect(screen.getByText('1,200 orders')).toBeInTheDocument();
    expect(screen.getByText('Orders this week')).toBeInTheDocument();
    const change = screen.getByText('+20%').parentElement!;
    expect(change).toHaveTextContent('Up+20%');
    expect(change).not.toHaveClass('tl:text-destructive');
    expect(screen.getByText('vs', { exact: false })).toHaveTextContent('vs 1,000 orders');
  });

  it('marks a rise as bad when lower is better', () => {
    renderKpi({ value: scalar({ value: 12, previous: 10 }) }, { higherIsBetter: false });
    expect(screen.getByText('+20%').parentElement).toHaveClass('tl:text-destructive');
  });

  it('shows a fall and no change', () => {
    const { unmount } = renderKpi({ value: scalar({ value: 8, previous: 10 }) });
    expect(screen.getByText('-20%').parentElement).toHaveTextContent('Down-20%');
    expect(screen.getByText('-20%').parentElement).toHaveClass('tl:text-destructive');
    unmount();
    renderKpi({ value: scalar({ value: 10, previous: 10 }) });
    expect(screen.getByText('No change')).toBeInTheDocument();
  });

  it('shows the difference when the previous value was zero', () => {
    renderKpi({ value: scalar({ value: 5, previous: 0, unit: 'USD' }) }, { decimals: 0 });
    expect(screen.getByText('$5', { selector: 'p > bdi' })).toBeInTheDocument();
    expect(screen.getByText('Up').parentElement).toHaveTextContent('Up$5');
  });

  it('shows progress toward a target', () => {
    const { container } = renderKpi(
      {
        value: scalar({ value: 31000, unit: 'USD' }),
        target: scalar({ value: 50000, unit: 'USD' }),
      },
      { decimals: 0 },
    );
    expect(screen.getByText('of', { exact: false })).toHaveTextContent('62% of $50,000');
    expect(container.querySelector('[style]')).toHaveStyle({ width: '62%' });
  });

  it('caps the target bar and shows text values as they are', () => {
    const { container } = renderKpi({
      value: scalar({ value: 'Healthy' }),
      target: scalar({ value: 1 }),
    });
    expect(screen.getByText('Healthy')).toBeInTheDocument();
    expect(container.querySelector('[style]')).toBeNull();
    const over = renderKpi({ value: scalar({ value: 3 }), target: scalar({ value: 2 }) });
    expect(over.container.querySelector('[style]')).toHaveStyle({ width: '100%' });
  });

  it('renders nothing without a scalar result', () => {
    const { container } = renderKpi({ value: [] });
    expect(container).toBeEmptyDOMElement();
  });

  it('takes translated text', () => {
    renderKpi(
      { value: scalar({ value: 12, previous: 10 }) },
      {},
      createKpiWidget({ locale: 'de-DE', labels: { up: 'Hoch', comparedTo: (p) => `ggü. ${p}` } }),
    );
    expect(screen.getByText('ggü.', { exact: false })).toHaveTextContent('ggü. 10');
    expect(screen.getByText('Hoch').parentElement).toHaveTextContent('Hoch+20 %');
  });

  describe('isolates numbers', () => {
    // The change line is the paragraph that starts with the arrow and the spoken direction.
    const changeLine = (container: HTMLElement) => container.querySelector('p:has(> span)')!;
    const card = (locale: string, labels = {}) =>
      renderKpi(
        { value: scalar({ value: 1200, previous: 1000 }), target: scalar({ value: 2000 }) },
        {},
        createKpiWidget({ locale, labels }),
      );

    it('puts the change amount in a <bdi>, with the spoken direction outside it', () => {
      const { container } = card('en-US');
      const amount = screen.getByText('+20%');
      expect(amount.tagName).toBe('BDI');
      expect(screen.getByText('Up').closest('bdi')).toBeNull();
      expect(changeLine(container).textContent).toBe('Up+20%vs 1,000');
    });

    it('puts the value in a <bdi> inside its paragraph, which keeps the page direction', () => {
      card('en-US');
      const value = screen.getByText('1,200');
      expect(value.tagName).toBe('BDI');
      expect(value.parentElement!.tagName).toBe('P');
      expect(value.parentElement).not.toHaveAttribute('dir');
    });

    it('isolates a text value from the data too', () => {
      renderKpi({ value: scalar({ value: 'مكتمل' }) });
      expect(screen.getByText('مكتمل').tagName).toBe('BDI');
    });

    it('puts the numbers in the comparison and the target each in a <bdi>', () => {
      card('en-US');
      expect(screen.getByText('1,000').tagName).toBe('BDI');
      expect(screen.getByText('60%').tagName).toBe('BDI');
      expect(screen.getByText('2,000').tagName).toBe('BDI');
      expect(screen.getByText('60%').parentElement).toHaveTextContent('60% of 2,000');
    });

    // A label is a first-strong isolate of its own, so in a right-to-left page `vs 1,000` keeps
    // its left-to-right order instead of taking the paragraph's.
    it('puts each label in a <bdi> of its own, inside its span or paragraph', () => {
      card('en-US');
      for (const [text, parent] of [
        ['vs 1,000', 'SPAN'],
        ['60% of 2,000', 'P'],
      ] as const) {
        const outer = [...document.querySelectorAll('bdi')].find((b) => b.textContent === text)!;
        expect(outer.parentElement!.tagName).toBe(parent);
        expect(outer.parentElement!.childNodes).toHaveLength(1);
        expect(outer.parentElement).not.toHaveAttribute('dir');
      }
    });

    it('shows a label that leaves out or repeats its number as plain text', () => {
      card('en-US', { comparedTo: () => 'vs last week', ofTarget: (s: string) => `${s} (${s})` });
      const compared = screen.getByText('vs last week');
      expect(compared.querySelector('bdi')).toBeNull();
      const target = screen.getByText('60% (60%)');
      expect(target.querySelector('bdi')).toBeNull();
    });

    // The text is what the card showed before its numbers were isolated, character for
    // character, so screen readers and copied text don't change.
    it.each(['en-US', 'ar-EG', 'he-IL'])('keeps the text the same in %s', (locale) => {
      const labels = locale === 'en-US' ? {} : { comparedTo: (p: string) => `مقابل ${p}` };
      const { container } = card(locale, labels);
      const compared = locale === 'en-US' ? 'vs ' : 'مقابل ';
      expect(changeLine(container).textContent).toBe(
        `Up${formatRatio(0.2, locale)}${compared}${formatValue(1000, { locale })}`,
      );
      expect(container.querySelector('p')!.textContent).toBe(formatValue(1200, { locale }));
      // CLDR's own direction marks are passed through untouched.
      expect(screen.getByText(formatRatio(0.2, locale)).tagName).toBe('BDI');
    });
  });

  it('declares its inputs, sizes and options', () => {
    expect(kpi.type).toBe('kpi');
    expect(Object.keys(kpi.inputs)).toEqual(['value', 'target']);
    expect(kpi.inputs.target!.required).toBe(false);
    expect(options()).toEqual({ format: 'auto', compact: false, higherIsBetter: true });
  });
});
