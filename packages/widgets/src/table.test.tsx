import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as z4 from 'zod/v4/core';
import type { TableResult, WidgetProps } from '@tileloom/react';
import {
  createTableWidget,
  defaultTableLabels,
  formatCell,
  tableOptionsSchema,
  VIRTUALIZE_AFTER,
  type TableOptions,
} from './table';

const options = (input: Partial<TableOptions> = {}) => z4.parse(tableOptionsSchema, input);

const orders: TableResult = {
  columns: [
    { key: 'customer.name', label: 'Customer', type: 'string' },
    { key: 'total', label: 'Total', type: 'number' },
    { key: 'placed', label: 'Placed', type: 'date' },
    { key: 'paid', type: 'boolean' },
  ],
  rows: [
    { 'customer.name': 'Zoë', total: 1200.5, placed: '2026-03-02', paid: true },
    { 'customer.name': 'adam', total: null, placed: '2026-01-15', paid: false },
    { 'customer.name': 'Bea', total: 80, placed: null, paid: null },
  ],
};

function renderTable(
  result: TableResult,
  opts: Partial<TableOptions> = {},
  widget = createTableWidget({ locale: 'en-US' }),
) {
  const Component = widget.component;
  const props: WidgetProps<TableOptions> = {
    widget: { id: 't', type: 'table', queries: [] },
    data: { rows: [{ shape: 'table', data: result }] },
    options: options(opts),
    isRefreshing: false,
  };
  return render(<Component {...props} />);
}

const column = (index: number) =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[index]!.textContent);

describe('formatCell', () => {
  const o = options();
  it('formats by column type and shows a dash for missing values', () => {
    expect(formatCell(1234.5, 'number', o, defaultTableLabels, 'en-US')).toBe('1,234.5');
    expect(
      formatCell(1234.5, 'number', options({ decimals: 2 }), defaultTableLabels, 'en-US'),
    ).toBe('1,234.50');
    expect(
      formatCell(1_500_000, 'number', options({ compact: true }), defaultTableLabels, 'en-US'),
    ).toBe('1.5M');
    expect(formatCell(true, 'boolean', o, defaultTableLabels)).toBe('Yes');
    expect(formatCell(false, 'boolean', o, { ...defaultTableLabels, no: 'Nein' })).toBe('Nein');
    expect(formatCell('2026-03-02', 'date', o, defaultTableLabels, 'en-US')).toBe('Mar 2, 2026');
    expect(formatCell('2026-03-02T14:05:00', 'date', o, defaultTableLabels, 'en-US')).toBe(
      'Mar 2, 2026, 2:05 PM',
    );
    expect(formatCell(null, 'string', o, defaultTableLabels)).toBe('–');
    expect(formatCell(undefined, 'number', o, defaultTableLabels)).toBe('–');
  });

  it('shows values of the wrong type as they are', () => {
    expect(formatCell('n/a', 'number', options(), defaultTableLabels)).toBe('n/a');
    expect(formatCell('not a date', 'date', options(), defaultTableLabels)).toBe('not a date');
  });

  it('treats markup as text', () => {
    expect(
      formatCell('<img src=x onerror=alert(1)>', 'string', options(), defaultTableLabels),
    ).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('table widget', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders headers and formatted cells, keys with dots included', () => {
    renderTable(orders);
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      'Customer',
      'Total',
      'Placed',
      'paid',
    ]);
    expect(column(0)).toEqual(['Zoë', 'adam', 'Bea']);
    expect(column(1)).toEqual(['1,200.5', '–', '80']);
    expect(column(3)).toEqual(['Yes', 'No', '–']);
  });

  it('sorts text A to Z first, ignoring case, and missing values last both ways', async () => {
    const user = userEvent.setup();
    renderTable(orders);
    await user.click(screen.getByRole('button', { name: 'Customer' }));
    expect(column(0)).toEqual(['adam', 'Bea', 'Zoë']);
    expect(screen.getByRole('columnheader', { name: 'Customer' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );

    await user.click(screen.getByRole('button', { name: 'Total' }));
    expect(column(1)).toEqual(['1,200.5', '80', '–']);
    expect(screen.getByRole('columnheader', { name: 'Total' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    expect(screen.getByRole('columnheader', { name: 'Customer' })).not.toHaveAttribute('aria-sort');
    await user.click(screen.getByRole('button', { name: 'Total' }));
    expect(column(1)).toEqual(['80', '1,200.5', '–']);
  });

  it('sorts dates by time', async () => {
    const user = userEvent.setup();
    renderTable(orders);
    await user.click(screen.getByRole('button', { name: 'Placed' }));
    expect(column(2)).toEqual(['Mar 2, 2026', 'Jan 15, 2026', '–']);
  });

  it('has plain headers when sorting is off', () => {
    renderTable(orders, { sortable: false });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('uses your labels', () => {
    renderTable(orders, {}, createTableWidget({ labels: { yes: 'Ja' } }));
    expect(column(3)[0]).toBe('Ja');
  });

  it('renders only the rows in view for long tables', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    // TanStack Virtual sizes the window from the scroller's client size.
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(330);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    const count = VIRTUALIZE_AFTER * 10;
    renderTable({
      columns: [{ key: 'n', type: 'number' }],
      rows: Array.from({ length: count }, (_, n) => ({ n })),
    });
    const table = screen.getByRole('table');
    expect(table).toHaveAttribute('aria-rowcount', String(count + 1));
    const rendered = within(table).getAllByRole('row').slice(1);
    expect(rendered.length).toBeGreaterThan(0);
    expect(rendered.length).toBeLessThan(50);
    expect(rendered[0]).toHaveAttribute('aria-rowindex', '2');
  });

  it('renders nothing without a table result', () => {
    const Component = createTableWidget().component;
    const { container } = render(
      <Component
        widget={{ id: 't', type: 'table', queries: [] }}
        data={{}}
        options={options()}
        isRefreshing={false}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
