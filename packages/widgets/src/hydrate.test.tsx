import type { ComponentType } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import type * as EChartsCore from 'echarts/core';
import * as z4 from 'zod/v4/core';
import type { ReactWidgetType, SeriesResult, ShapedResult, WidgetProps } from '@tileloom/react';
import { createBarWidget } from './bar';
import { createKpiWidget } from './kpi';
import { createLineWidget } from './line';

// A server renders the KPI's <bdi> numbers and the chart's left-to-right host the same way the
// browser does, so a right-to-left page hydrates without a mismatch.

vi.mock('echarts/core', async (original) => ({
  ...(await original<typeof EChartsCore>()),
  init: vi.fn(() => ({ setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() })),
}));

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const sales: SeriesResult = {
  x: { type: 'string', label: 'المنطقة' },
  series: [
    {
      key: 'sales',
      label: 'مبيعات Q1',
      points: [
        ['الشمال', -500],
        ['West', 300],
      ],
    },
  ],
};

// `any` lets widget types with different options schemas share this helper.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function tile(type: ReactWidgetType<any>, data: Record<string, ShapedResult[]>) {
  const Component = type.component as ComponentType<WidgetProps<unknown>>;
  return (
    <Component
      widget={{ id: type.type, type: type.type, queries: [] }}
      data={data}
      options={z4.parse(type.optionsSchema!, {})}
      isRefreshing={false}
    />
  );
}

it('hydrates KPI and chart tiles in a right-to-left page without a mismatch', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const error = vi.spyOn(console, 'error');
  const warn = vi.spyOn(console, 'warn');
  const onRecoverableError = vi.fn();
  const series = { primary: [{ shape: 'series' as const, data: sales }] };
  const page = (
    <div dir="rtl">
      {tile(createKpiWidget({ locale: 'ar-EG', labels: { comparedTo: (p) => `مقابل ${p}` } }), {
        value: [{ shape: 'scalar', data: { value: -1200, previous: -1290 } }],
        target: [{ shape: 'scalar', data: { value: 2000 } }],
      })}
      {tile(createKpiWidget({ locale: 'en-US' }), {
        value: [{ shape: 'scalar', data: { value: 42, previous: 30, unit: 'errors' } }],
      })}
      {tile(createLineWidget({ locale: 'en-US' }), series)}
      {tile(createBarWidget({ locale: 'ar-EG' }), series)}
    </div>
  );
  const html = renderToString(page);
  expect(html).toContain('<bdi');
  expect(html).toContain('dir="ltr"');

  const container = document.createElement('div');
  // As a browser would have parsed it from the server's response.
  container.append(...new DOMParser().parseFromString(html, 'text/html').body.childNodes);
  document.body.append(container);
  const before = container.innerHTML;
  env.IS_REACT_ACT_ENVIRONMENT = true;
  await act(async () => {
    root = hydrateRoot(container, page, { onRecoverableError });
  });
  expect(container.innerHTML).toBe(before);
  expect(container.querySelectorAll('bdi').length).toBeGreaterThanOrEqual(5);
  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
});

it('hydrates a chart while its drawing code is on its way, then draws it when it arrives', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.resetModules();
  // The chart's import() settles when the test says so, as on a slow connection (decision 196).
  let arrive!: () => void;
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  vi.doMock('./charts/echarts-line', async (original) => {
    await arrived;
    return original();
  });
  try {
    const { createLineWidget: create } = await import('./line');
    const echarts = await import('echarts/core');
    const error = vi.spyOn(console, 'error');
    const onRecoverableError = vi.fn();
    const page = tile(create({ locale: 'en-US' }), {
      primary: [{ shape: 'series', data: sales }],
    });
    const html = renderToString(page);
    const container = document.createElement('div');
    container.append(...new DOMParser().parseFromString(html, 'text/html').body.childNodes);
    document.body.append(container);
    const before = container.innerHTML;
    env.IS_REACT_ACT_ENVIRONMENT = true;
    await act(async () => {
      root = hydrateRoot(container, page, { onRecoverableError });
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(container.innerHTML).toBe(before);
    expect(container.querySelector('[dir="ltr"]')).toBeEmptyDOMElement();
    expect(container.querySelector('table')).not.toBeNull();
    expect(echarts.init).not.toHaveBeenCalled();

    await act(async () => {
      arrive();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(echarts.init).toHaveBeenCalledWith(container.querySelector('[dir="ltr"]'), null, {
      renderer: 'svg',
    });
    expect(echarts.init).toHaveBeenCalledTimes(1);
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  } finally {
    vi.doUnmock('./charts/echarts-line');
  }
});
