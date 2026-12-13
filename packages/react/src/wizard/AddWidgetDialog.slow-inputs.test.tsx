import { expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as z from 'zod';
import { defineDataSource, type Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard } from '../Dashboard';
import { TextInput } from '../test/host-inputs';
import { defineWidgetType } from '../widget-type';

// The host-input chunk on a slow connection: it arrives when the test lets it.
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

it('keeps the input someone is typing in when the host-input chunk arrives late', async () => {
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
  await user.click(within(dialog).getByRole('radio', { name: 'KPI' }));
  await user.click(within(dialog).getByRole('button', { name: 'Next' }));
  // The chunk is still on its way, so the built-in input shows.
  const store = await within(dialog).findByRole('textbox', { name: 'Store' });
  expect(store).not.toHaveAttribute('data-host');
  await user.type(store, 'a');

  await act(async () => {
    chunk.arrive();
    await vi.dynamicImportSettled();
  });
  expect(within(dialog).getByRole('textbox', { name: 'Store' })).toBe(store);
  expect(store).toHaveFocus();
  await user.type(store, 'b');
  // Typing re-renders the field, so a swap would show here.
  const after = within(dialog).getByRole('textbox', { name: 'Store' });
  expect(after).toBe(store);
  expect(after).not.toHaveAttribute('data-host');
  expect(document.activeElement).toBe(store);
  expect(after).toHaveValue('ab');

  // Fields that first show after it arrived are the host's.
  await user.click(within(dialog).getByRole('button', { name: 'Next' }));
  expect(await within(dialog).findByRole('textbox', { name: 'prefix' })).toHaveAttribute(
    'data-host',
    'text',
  );
});
