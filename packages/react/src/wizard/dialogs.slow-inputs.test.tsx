import { expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard } from '../Dashboard';
import { hostInputs } from '../test/host-inputs';

// The host-input frame on a slow connection: it arrives when the test lets it.
const chunk = vi.hoisted(() => {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  return { arrive, arrived };
});
vi.mock('./HostField', async (original) => {
  await chunk.arrived;
  return original();
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  variables: [{ name: 'q', type: 'text', label: 'Search' }],
  layout: { lg: [] },
  widgets: [],
};

it('keeps the inputs of an open dialog when the frame arrives, and uses it from the next opening', async () => {
  const user = userEvent.setup();
  render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[]}
      dataSources={[]}
      defaultMode="edit"
      inputComponents={hostInputs}
      queryClient={new QueryClient()}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Edit filters' }));
  const dialog = await screen.findByRole('dialog', { name: 'Edit filters' });
  // Let the wizard's chunk arrive too, which hands the dialog its field.
  await act(() => vi.dynamicImportSettled());
  const label = within(dialog).getByRole('textbox', { name: 'Label' });
  expect(label).not.toHaveAttribute('data-host');
  await user.type(label, 'Find');

  await act(async () => {
    chunk.arrive();
    await vi.dynamicImportSettled();
  });
  expect(within(dialog).getByRole('textbox', { name: 'Label' })).toBe(label);
  expect(label).toHaveFocus();
  expect(label).toHaveValue('SearchFind');
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

  await user.click(screen.getByRole('button', { name: 'Edit filters' }));
  const next = await screen.findByRole('dialog', { name: 'Edit filters' });
  expect(within(next).getByRole('textbox', { name: 'Label' })).toHaveAttribute('data-host', 'text');
});
