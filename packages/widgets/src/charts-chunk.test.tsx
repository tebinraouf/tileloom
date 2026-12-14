import type { ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as z4 from 'zod/v4/core';
import type { ReactWidgetType, SeriesResult, WidgetProps } from '@tileloom/react';

// Line and bar charts download ECharts with import() when the first one draws (decision 196).
// These tests make that download fail, which a test that shares the module can't do.

const sales: SeriesResult = {
  x: { type: 'string' },
  series: [{ key: 'sales', label: 'Sales', points: [['North', 10]] }],
};

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.doUnmock('./charts/echarts-line');
  vi.doUnmock('./charts/echarts-bar');
  vi.unstubAllGlobals();
});

// `any` lets both chart types share this helper.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function chart(type: ReactWidgetType<any>, id: string) {
  const Component = type.component as (props: WidgetProps<unknown>) => ReactNode;
  return (
    <Component
      key={id}
      widget={{ id, type: type.type, queries: [] }}
      data={{ primary: [{ shape: 'series', data: sales }] }}
      options={z4.parse(type.optionsSchema!, {})}
      isRefreshing={false}
    />
  );
}

describe.each([
  ['line', './charts/echarts-line', async () => (await import('./line')).createLineWidget],
  ['bar', './charts/echarts-bar', async () => (await import('./bar')).createBarWidget],
] as const)('a %s chart whose ECharts download fails', (_, chunk, factory) => {
  it('shows the message in every chart of that type, asks once and throws nothing', async () => {
    const requested = vi.fn();
    vi.doMock(chunk, () => {
      requested();
      throw new Error('offline');
    });
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const create = await factory();
      const type = create({ labels: { chartFailed: 'Chart unavailable.' } });
      const { rerender } = render(<div>{[chart(type, 'a')]}</div>);
      expect(await screen.findByRole('status')).toHaveTextContent('Chart unavailable.');
      // A second chart of the type shows the same message without asking again.
      rerender(<div>{[chart(type, 'a'), chart(type, 'b')]}</div>);
      await waitFor(() => expect(screen.getAllByRole('status')).toHaveLength(2));
      expect(screen.getAllByRole('table')).toHaveLength(2);
      expect(requested).toHaveBeenCalledTimes(1);
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});
