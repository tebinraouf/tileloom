import { expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard } from './Dashboard';
import { TextInput } from './test/host-inputs';

// What a dropped connection does to the filter bar's adapter: the import rejects.
vi.mock('./HostFilter', () => {
  throw new Error('offline');
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  variables: [{ name: 'q', type: 'text', label: 'Search' }],
  layout: { lg: [] },
  widgets: [],
};

it('keeps the built-in fields, working, when the adapter cannot be downloaded', async () => {
  const onVariablesChange = vi.fn();
  const error = vi.spyOn(console, 'error');
  render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[]}
      dataSources={[]}
      inputComponents={{ text: TextInput }}
      onVariablesChange={onVariablesChange}
      queryClient={new QueryClient()}
    />,
  );
  await act(() => vi.dynamicImportSettled());
  const search = within(screen.getByRole('group', { name: 'Filters' })).getByRole('textbox', {
    name: 'Search',
  });
  expect(search).not.toHaveAttribute('data-host');
  await userEvent.setup().type(search, 'tea{Enter}');
  expect(onVariablesChange).toHaveBeenLastCalledWith({ q: 'tea' });
  expect(error).not.toHaveBeenCalled();
});
