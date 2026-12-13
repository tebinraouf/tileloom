import { expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as z from 'zod';
import { defineDataSource, type Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard } from '../Dashboard';
import { TextInput } from '../test/host-inputs';
import { defineWidgetType } from '../widget-type';

// The host-input chunk can't be downloaded until the test brings the connection back.
const net = vi.hoisted(() => ({ online: false }));
vi.mock('./HostField', async (original) => {
  if (!net.online) throw new Error('Failed to fetch dynamically imported module');
  return original();
});

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: z.object({ storeId: z.string().meta({ title: 'Store' }) }),
  query: async () => ({ value: 1 }),
});
const kpi = defineWidgetType({
  type: 'kpi',
  name: 'KPI',
  inputs: { primary: { shapes: ['scalar'] } },
  optionsSchema: z.object({ prefix: z.string().default('$') }),
  component: () => <p>kpi</p>,
});
const empty: DashboardJson = { version: 2, title: 'Sales', layout: { lg: [] }, widgets: [] };

const onChange = vi.fn();
// Not silenced, so React's own errors still show.
const error = vi.spyOn(console, 'error');

it("keeps the built-in inputs, working, when the host-input chunk can't be downloaded", async () => {
  const user = userEvent.setup();
  render(
    <Dashboard
      dashboard={empty}
      widgetTypes={[kpi]}
      dataSources={[revenue]}
      defaultMode="edit"
      onChange={onChange}
      inputComponents={{ text: TextInput }}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Add widget' }));
  const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
  await act(() => vi.dynamicImportSettled());
  await user.click(within(dialog).getByRole('radio', { name: 'KPI' }));
  await user.click(within(dialog).getByRole('button', { name: 'Next' }));
  const store = await within(dialog).findByRole('textbox', { name: 'Store' });
  expect(store).not.toHaveAttribute('data-host');
  expect(screen.queryByRole('alert')).toBeNull();

  // Validation and focus work as they do with no input components (decision 157).
  const next = within(dialog).getByRole('button', { name: 'Next' });
  await user.click(next);
  expect(store).toHaveAccessibleDescription('Required');
  expect(document.activeElement).toBe(next);
  await user.type(store, 'a');
  expect(document.activeElement).toBe(store);

  await user.click(within(dialog).getByRole('button', { name: 'Next' }));
  const title = await within(dialog).findByRole('textbox', { name: 'Title' });
  expect(title).not.toHaveAttribute('data-host');
  expect(within(dialog).getByRole('textbox', { name: 'prefix' })).not.toHaveAttribute('data-host');
  await user.type(title, 'Store A');
  await user.click(within(dialog).getByRole('button', { name: 'Add' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(onChange.mock.lastCall![0].widgets[0]).toMatchObject({
    title: 'Store A',
    queries: [{ params: { storeId: 'a' } }],
  });

  // Nothing tells the person about it.
  expect(error.mock.calls.filter(([m]) => String(m).startsWith('tileloom:'))).toEqual([]);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('the next opening tries again', async () => {
  net.online = true;
  const user = userEvent.setup();
  render(
    <Dashboard
      dashboard={empty}
      widgetTypes={[kpi]}
      dataSources={[revenue]}
      defaultMode="edit"
      inputComponents={{ text: TextInput }}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Add widget' }));
  const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
  await act(() => vi.dynamicImportSettled());
  await user.click(within(dialog).getByRole('radio', { name: 'KPI' }));
  await user.click(within(dialog).getByRole('button', { name: 'Next' }));
  expect(await within(dialog).findByRole('textbox', { name: 'Store' })).toHaveAttribute(
    'data-host',
    'text',
  );
});
