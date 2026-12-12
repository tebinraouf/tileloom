import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as z from 'zod';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { defineAction } from '@tileloom/core/actions';
import { Dashboard } from '../Dashboard';
import { formWidget } from '../form-widget';
import { TextInput } from '../test/host-inputs';

// The host-input chunk can't be downloaded.
vi.mock('../wizard/HostField', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

const dashboard: DashboardJson = {
  version: 2,
  title: 'Notes',
  layout: { lg: [{ i: 'form-1', x: 0, y: 0, w: 4, h: 4 }] },
  widgets: [{ id: 'form-1', type: 'form', queries: [], options: { action: 'note' } }],
};

it('shows the built-in inputs when the host-input chunk fails to load', async () => {
  const run = vi.fn(async (_input: unknown) => null);
  const action = defineAction({
    id: 'note',
    name: 'Add note',
    inputSchema: z.object({ text: z.string().meta({ title: 'Text' }) }),
    run,
  });
  const user = userEvent.setup();
  render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[formWidget]}
      dataSources={[]}
      actions={[action]}
      inputComponents={{ text: TextInput }}
    />,
  );
  const input = await screen.findByRole('textbox', { name: 'Text' });
  expect(input).not.toHaveAttribute('data-host');
  // The dashboard is still there, and the form still runs.
  expect(screen.getByRole('heading', { name: 'Notes' })).toBeInTheDocument();
  await user.type(input, 'hello');
  await user.click(screen.getByRole('button', { name: 'Add note' }));
  expect(await screen.findByText('Done')).toBeInTheDocument();
  expect(run.mock.calls[0]![0]).toEqual({ text: 'hello' });
});
