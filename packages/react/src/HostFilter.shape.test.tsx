import { describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { QueryClient } from '@tanstack/react-query';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard } from './Dashboard';
import { TextInput } from './test/host-inputs';

// The adapter in HostFilter.tsx doesn't build the fields: it takes the elements FilterBar made and
// reads into them with `cloneElement` and children indexes. This test hands FilterBar a stand-in
// adapter that keeps those elements, and checks the shape the adapter relies on, so a change to
// FilterBar's markup fails here with a message and not as a broken host field.
const seen = vi.hoisted(() => ({ fields: [] as unknown[] }));
vi.mock('./HostFilter', () => ({
  default: (setHost: (next: () => unknown) => void) =>
    setHost(() => ({ fields }: { fields: ReactNode[] }) => {
      seen.fields = fields;
      return fields;
    }),
}));

const SHAPE =
  "FilterBar's field elements changed shape, and HostFilter.tsx reads into them. Change the adapter to match";

type Built = ReactElement<{ children?: unknown; className?: unknown; value?: unknown }>;

/** The element's children as an array of three elements or empty slots, or fails. */
function three(element: unknown, what: string) {
  expect(isValidElement(element), `${SHAPE}: ${what} is not an element`).toBe(true);
  const { children, className } = (element as Built).props;
  expect(typeof className, `${SHAPE}: ${what} has no className`).toBe('string');
  expect(
    Array.isArray(children) && children.length,
    `${SHAPE}: ${what} should have 3 children`,
  ).toBe(3);
  return children as [Built, Built, Built];
}

const dashboard: DashboardJson = {
  version: 2,
  title: 'Shape',
  variables: [
    { name: 'q', type: 'text', label: 'Search' },
    { name: 'n', type: 'number', label: 'Top', default: 5 },
    { name: 'r', type: 'select', label: 'Region', options: [{ value: 'eu', label: 'Europe' }] },
    {
      name: 's',
      type: 'dateRange',
      label: 'Span',
      default: { from: '2026-01-01', to: '2026-02-01' },
    },
  ],
  layout: { lg: [] },
  widgets: [],
};

describe("the filter bar's fields, as the host-input adapter reads them", () => {
  it('are a frame with a label, a control that has the shown value, and an error slot', async () => {
    render(
      <Dashboard
        dashboard={dashboard}
        widgetTypes={[]}
        dataSources={[]}
        queryClient={new QueryClient()}
        inputComponents={{ text: TextInput }}
      />,
    );
    await act(() => vi.dynamicImportSettled());
    const [text, number, select, range] = seen.fields;

    expect(three(text, 'a text field')[1].props.value, `${SHAPE}: text value`).toBe('');
    expect(three(number, 'a number field')[1].props.value, `${SHAPE}: number value`).toBe('5');
    expect(three(select, 'a dropdown field')[1].props.value, `${SHAPE}: dropdown value`).toBe('');

    // A range: its group, a row with an input either side of the separator, and an error slot.
    const row = three(range, 'a date range field')[1];
    const [from, , to] = three(row, "a date range's row");
    expect(from.props.value, `${SHAPE}: the range's first input`).toBe('2026-01-01');
    expect(to.props.value, `${SHAPE}: the range's second input`).toBe('2026-02-01');
  });
});
