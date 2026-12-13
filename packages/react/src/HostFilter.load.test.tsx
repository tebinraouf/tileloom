import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import type { DashboardProps } from './Dashboard';
import { Switch, TextInput } from './test/host-inputs';

// Counts how often the filter bar's adapter and the host-input frame are asked for. The modules
// themselves are the real ones. Each test loads the dashboard afresh, so none of them depends on
// what another one loaded before it.
const loads = { adapter: 0, frame: 0 };
beforeEach(() => {
  vi.resetModules();
  loads.adapter = 0;
  loads.frame = 0;
  vi.doMock('./HostFilter', async (original) => {
    loads.adapter += 1;
    return original();
  });
  vi.doMock('./wizard/HostField', async (original) => {
    loads.frame += 1;
    return original();
  });
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  variables: [
    { name: 'top', type: 'number', label: 'Top' },
    { name: 'q', type: 'text', label: 'Search' },
  ],
  layout: { lg: [] },
  widgets: [],
};

async function show(props: Partial<DashboardProps>) {
  const { Dashboard } = await import('./Dashboard');
  const view = render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[]}
      dataSources={[]}
      queryClient={new QueryClient()}
      {...props}
    />,
  );
  await act(() => vi.dynamicImportSettled());
  await act(() => vi.dynamicImportSettled());
  return view;
}

const search = () =>
  within(screen.getByRole('group', { name: 'Filters' })).getByRole('textbox', { name: 'Search' });

describe('the filter bar', () => {
  it('asks for nothing without inputComponents', async () => {
    await show({});
    expect(loads).toEqual({ adapter: 0, frame: 0 });
  });

  it('asks for the adapter, but not the frame, when no key matches a filter', async () => {
    const view = await show({ inputComponents: { boolean: Switch, email: TextInput } });
    expect(loads).toEqual({ adapter: 1, frame: 0 });
    expect(search()).not.toHaveAttribute('data-host');
    view.unmount();
  });

  it('asks for the frame once a filter has a component', async () => {
    await show({ inputComponents: { text: TextInput } });
    expect(loads).toEqual({ adapter: 1, frame: 1 });
    expect(search()).toHaveAttribute('data-host', 'text');
  });
});
