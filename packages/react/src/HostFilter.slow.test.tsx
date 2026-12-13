import { expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard } from './Dashboard';
import { hostInputs } from './test/host-inputs';

// The host-input frame on a slow connection: it arrives when the test lets it.
const chunk = vi.hoisted(() => {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  return { arrive, arrived };
});
vi.mock('./wizard/HostField', async (original) => {
  await chunk.arrived;
  return original();
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  variables: [
    { name: 'q', type: 'text', label: 'Search' },
    { name: 'top', type: 'number', label: 'Top' },
  ],
  layout: { lg: [] },
  widgets: [],
};

it('never swaps a field while focus is in the filter bar', async () => {
  const user = userEvent.setup();
  const onVariablesChange = vi.fn();
  render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[]}
      dataSources={[]}
      inputComponents={hostInputs}
      onVariablesChange={onVariablesChange}
      queryClient={new QueryClient()}
    />,
  );
  // The filter bar's adapter arrives first. It takes over while focus is outside the bar, with
  // the built-in fields, and asks for the frame.
  await act(() => vi.dynamicImportSettled());
  const bar = within(screen.getByRole('group', { name: 'Filters' }));
  const search = bar.getByRole('textbox', { name: 'Search' });
  await user.type(search, 'te');
  await act(async () => {
    chunk.arrive();
    await vi.dynamicImportSettled();
  });
  await user.type(search, 'a');
  // Well past the time the swap would take: still the same element, focused, with the text.
  await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
  expect(bar.getByRole('textbox', { name: 'Search' })).toBe(search);
  expect(search).toHaveFocus();
  expect(search).toHaveValue('tea');

  // Once focus leaves the bar, the host's components take over with the same values.
  act(() => search.blur());
  await waitFor(() =>
    expect(bar.getByRole('textbox', { name: 'Search' })).toHaveAttribute('data-host', 'text'),
  );
  expect(bar.getByRole('textbox', { name: 'Search' })).toHaveValue('tea');
  expect(bar.getByRole('textbox', { name: 'Top' })).toHaveAttribute('data-host', 'number');
  expect(onVariablesChange).toHaveBeenLastCalledWith({ q: 'tea' });
});
