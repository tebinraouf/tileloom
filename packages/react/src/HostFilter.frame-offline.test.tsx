import { expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard } from './Dashboard';
import { hostInputs } from './test/host-inputs';

// The host-input frame can't be downloaded: its import rejects.
vi.mock('./wizard/HostField', () => {
  throw new Error('offline');
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  variables: [
    { name: 'q', type: 'text', label: 'Search' },
    { name: 'span', type: 'dateRange', label: 'Span' },
  ],
  layout: { lg: [] },
  widgets: [],
};

it('keeps every built-in field when the frame cannot be downloaded, with no message', async () => {
  const error = vi.spyOn(console, 'error');
  render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[]}
      dataSources={[]}
      defaultMode="edit"
      inputComponents={{ ...hostInputs, date: hostInputs.text! }}
      queryClient={new QueryClient()}
    />,
  );
  await act(() => vi.dynamicImportSettled());
  await act(() => vi.dynamicImportSettled());
  const bar = within(screen.getByRole('group', { name: 'Filters' }));
  expect(bar.getByRole('textbox', { name: 'Search' })).not.toHaveAttribute('data-host');
  expect(bar.getByLabelText('Span, from')).toHaveAttribute('type', 'date');
  expect(error).not.toHaveBeenCalled();
});
