import { StrictMode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EChartsType } from 'echarts/core';
import type { SeriesResult } from '@tileloom/react';
import { ChartBody, defaultChartLabels, plottedOf } from './cartesian';
import type { LoadECharts } from './EChart';

// The drawing code arrives through import() once the chart has mounted (decision 196). These
// tests hand ChartBody a `load` they control, in place of the chart's import().

const sales: SeriesResult = {
  x: { type: 'string', label: 'Region' },
  series: [{ key: 'sales', label: 'Sales', points: [['North', 10]] }],
};
const plotted = plottedOf([sales]);
const format = { format: 'number' } as const;
const option = () => ({ series: [] });

function engine() {
  const chart = { setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() };
  const init = vi.fn((_node: HTMLElement) => chart as unknown as EChartsType);
  return { chart, init };
}

/** A load whose promise settles when the test says so. */
function heldBack() {
  let arrive!: (value: { init: (node: HTMLElement) => EChartsType }) => void;
  let fail!: (reason: unknown) => void;
  const promise = new Promise<{ init: (node: HTMLElement) => EChartsType }>((resolve, reject) => {
    arrive = resolve;
    fail = reject;
  });
  const load = vi.fn<LoadECharts>(() => promise);
  return { load, arrive, fail };
}

const body = (load: LoadECharts, labels = defaultChartLabels) => (
  <ChartBody
    option={option}
    load={load}
    plotted={plotted}
    options={format}
    labels={labels}
    locale="en-US"
  />
);

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a chart whose drawing code is still on its way', () => {
  it('asks for it once mounted, draws nothing until it arrives, then sets the option', async () => {
    const { load, arrive } = heldBack();
    const { chart, init } = engine();
    const { container } = render(body(load));
    expect(load).toHaveBeenCalledTimes(1);
    expect(init).not.toHaveBeenCalled();
    // A blank plot area, as a server draws it: no spinner and no message.
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(container.querySelector('[dir="ltr"]')).toBeEmptyDOMElement();
    // The screen-reader table doesn't wait.
    expect(screen.getByRole('table', { name: 'Chart data' })).toBeInTheDocument();

    await act(async () => arrive({ init }));
    expect(init).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledWith(container.querySelector('[dir="ltr"]'));
    expect(chart.setOption).toHaveBeenCalledWith(option(), { notMerge: true });
  });

  it('never draws when the tile is gone before the code arrives', async () => {
    const { load, arrive } = heldBack();
    const { init } = engine();
    const { unmount } = render(body(load));
    unmount();
    await act(async () => arrive({ init }));
    expect(init).not.toHaveBeenCalled();
  });

  it('makes exactly one ECharts instance under StrictMode', async () => {
    const { load, arrive } = heldBack();
    const { chart, init } = engine();
    const { unmount } = render(<StrictMode>{body(load)}</StrictMode>);
    await act(async () => arrive({ init }));
    expect(init).toHaveBeenCalledTimes(1);
    expect(chart.dispose).not.toHaveBeenCalled();
    unmount();
    expect(chart.dispose).toHaveBeenCalledTimes(1);
  });
});

describe('a chart whose drawing code could not be downloaded', () => {
  it('says so in the plot area, keeps the table and lets nothing escape', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const { load, fail } = heldBack();
      render(body(load, { ...defaultChartLabels, chartFailed: 'No chart today.' }));
      await act(async () => fail(new Error('offline')));
      const status = screen.getByRole('status');
      expect(status).toHaveTextContent('No chart today.');
      // Outside the left-to-right host, so the text follows the page's direction.
      expect(status.closest('[dir]')).toBeNull();
      expect(status.closest('[aria-hidden]')).toBeNull();
      expect(status.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      expect(screen.getByRole('table', { name: 'Chart data' })).toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('shows the English message by default', async () => {
    render(body(() => Promise.reject(new Error('offline'))));
    expect((await screen.findByRole('status')).textContent).toBe(
      "Couldn't show this chart. Reload the page to try again.",
    );
  });
});
