import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import * as z4 from 'zod/v4/core';
import type { Column, TableResult, WidgetProps } from '@tileloom/react';
import { createListWidget, listOptionsSchema, listParts, type ListOptions } from './list';
import { VIRTUALIZE_AFTER } from './virtual-window';

const options = (input: Partial<ListOptions> = {}) => z4.parse(listOptionsSchema, input);

const columns: Column[] = [
  { key: 'id', type: 'number' },
  { key: 'name', label: 'Name', type: 'string' },
  { key: 'team', type: 'string' },
  { key: 'joined', type: 'date' },
  { key: 'score', type: 'number' },
];

const people: TableResult = {
  columns,
  rows: [
    { id: 1, name: 'Ana', team: 'Support', joined: '2025-04-01', score: 1520.25 },
    { id: 2, name: '<b>Bo</b>', team: null, joined: null, score: null },
  ],
};

function renderList(
  result: TableResult,
  opts: Partial<ListOptions> = {},
  widget = createListWidget({ locale: 'en-US' }),
) {
  const Component = widget.component;
  const props: WidgetProps<ListOptions> = {
    widget: { id: 'l', type: 'list', queries: [] },
    data: { items: [{ shape: 'table', data: result }] },
    options: options(opts),
    isRefreshing: false,
  };
  return render(<Component {...props} />);
}

describe('listParts', () => {
  it('defaults to the first text column, the next text or date column and the first number', () => {
    const parts = listParts(columns, options());
    expect([parts.primary?.key, parts.secondary?.key, parts.value?.key]).toEqual([
      'name',
      'team',
      'id',
    ]);
  });

  it('uses the keys from the options, and leaves a part empty when its key is missing', () => {
    const parts = listParts(
      columns,
      options({ secondary: 'joined', value: 'score', primary: 'nope' }),
    );
    expect([parts.primary?.key, parts.secondary?.key, parts.value?.key]).toEqual([
      undefined,
      'joined',
      'score',
    ]);
  });

  it('falls back to a date column for the main text when there is no text column', () => {
    const parts = listParts(
      [
        { key: 'n', type: 'number' },
        { key: 'd', type: 'date' },
      ],
      options(),
    );
    expect([parts.primary?.key, parts.secondary?.key, parts.value?.key]).toEqual([
      'd',
      undefined,
      'n',
    ]);
  });
});

describe('list widget', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows one item per row with formatted text, as text', () => {
    renderList(people, { value: 'score', decimals: 1 });
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('AnaSupport1,520.3');
    expect(within(items[1]!).getByText('<b>Bo</b>')).toBeInTheDocument();
    expect(items[1]).toHaveTextContent('–');
  });

  it('leaves out the second line when there is no column for it', () => {
    renderList({ columns: [{ key: 'name', type: 'string' }], rows: [{ name: 'Solo' }] });
    expect(screen.getByRole('listitem')).toHaveStyle({ height: '36px' });
  });

  it('renders only the items in view for long lists', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    // TanStack Virtual sizes the window from the scroller's client size.
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    const count = VIRTUALIZE_AFTER * 10;
    renderList({
      columns: [{ key: 'name', type: 'string' }],
      rows: Array.from({ length: count }, (_, n) => ({ name: `Item ${n}` })),
    });
    const items = screen.getAllByRole('listitem');
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThan(40);
    expect(items[0]).toHaveAttribute('aria-setsize', String(count));
    expect(items[0]).toHaveAttribute('aria-posinset', '1');
  });

  it('renders nothing without a table result', () => {
    const Component = createListWidget().component;
    const { container } = render(
      <Component
        widget={{ id: 'l', type: 'list', queries: [] }}
        data={{}}
        options={options()}
        isRefreshing={false}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
