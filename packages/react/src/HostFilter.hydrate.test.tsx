import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { QueryClient } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { act, waitFor, within } from '@testing-library/react';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard } from './Dashboard';
import { hostInputs } from './test/host-inputs';

// The host's inputs are never rendered on the server: the bar is built-in there and at
// hydration, and swaps afterwards (decision 188).

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  variables: [
    { name: 'q', type: 'text', label: 'Search' },
    { name: 'top', type: 'number', label: 'Top', default: 3 },
    { name: 'span', type: 'dateRange', label: 'Span' },
  ],
  layout: { lg: [] },
  widgets: [],
};

it('renders the built-in bar on the server and hydrates it without a warning', async () => {
  const error = vi.spyOn(console, 'error');
  const warn = vi.spyOn(console, 'warn');
  const onRecoverableError = vi.fn();
  const page = (
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[]}
      dataSources={[]}
      inputComponents={{ ...hostInputs, date: hostInputs.text! }}
      queryClient={new QueryClient()}
    />
  );
  const html = renderToString(page);
  expect(html).not.toContain('data-host');
  expect(html).toContain('type="date"');

  const container = document.createElement('div');
  // As a browser would have parsed it from the server's response.
  container.append(...new DOMParser().parseFromString(html, 'text/html').body.childNodes);
  document.body.append(container);
  env.IS_REACT_ACT_ENVIRONMENT = true;
  await act(async () => {
    root = hydrateRoot(container, page, { onRecoverableError });
  });
  const bar = within(container.querySelector<HTMLElement>('.tl-filters')!);
  await waitFor(() =>
    expect(bar.getByRole('textbox', { name: 'Search' })).toHaveAttribute('data-host'),
  );
  expect(bar.getByLabelText('Top')).toHaveValue('3');
  expect(bar.getByLabelText('Span, to')).toHaveAttribute('data-host', 'text');
  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
});
