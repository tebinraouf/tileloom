import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import * as z4 from 'zod/v4/core';
import type { ScalarResult, ShapedResult, WidgetProps } from '@tileloom/react';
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
    const change = screen.getByText('+20%');
    expect(change).toHaveTextContent('Up+20%');
    expect(change).not.toHaveClass('tl:text-destructive');
    expect(screen.getByText('vs 1,000 orders')).toBeInTheDocument();
  });

  it('marks a rise as bad when lower is better', () => {
    renderKpi({ value: scalar({ value: 12, previous: 10 }) }, { higherIsBetter: false });
    expect(screen.getByText('+20%')).toHaveClass('tl:text-destructive');
  });

  it('shows a fall and no change', () => {
    const { unmount } = renderKpi({ value: scalar({ value: 8, previous: 10 }) });
    expect(screen.getByText('-20%')).toHaveTextContent('Down-20%');
    expect(screen.getByText('-20%')).toHaveClass('tl:text-destructive');
    unmount();
    renderKpi({ value: scalar({ value: 10, previous: 10 }) });
    expect(screen.getByText('No change')).toBeInTheDocument();
  });

  it('shows the difference when the previous value was zero', () => {
    renderKpi({ value: scalar({ value: 5, previous: 0, unit: 'USD' }) }, { decimals: 0 });
    expect(screen.getByText('$5', { selector: 'p' })).toBeInTheDocument();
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
    expect(screen.getByText('62% of $50,000')).toBeInTheDocument();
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
    expect(screen.getByText('ggü. 10')).toBeInTheDocument();
    expect(screen.getByText('Hoch').parentElement).toHaveTextContent('Hoch+20 %');
  });

  it('declares its inputs, sizes and options', () => {
    expect(kpi.type).toBe('kpi');
    expect(Object.keys(kpi.inputs)).toEqual(['value', 'target']);
    expect(kpi.inputs.target!.required).toBe(false);
    expect(options()).toEqual({ format: 'auto', compact: false, higherIsBetter: true });
  });
});
