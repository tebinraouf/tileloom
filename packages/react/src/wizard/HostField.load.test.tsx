import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as z from 'zod';
import { defineDataSource, type Dashboard as DashboardJson } from '@tileloom/core';
import { defineAction } from '@tileloom/core/actions';
import type { DashboardProps } from '../Dashboard';
import { TextInput } from '../test/host-inputs';
import { defineWidgetType } from '../widget-type';

// Counts how often the host-input chunk is asked for. The module itself is the real one. Each
// test loads the dashboard afresh, so none of them depends on what another one loaded before it.
const loads = { count: 0 };
beforeEach(() => {
  vi.resetModules();
  loads.count = 0;
  vi.doMock('./HostField', async (original) => {
    loads.count += 1;
    return original();
  });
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
const action = defineAction({
  id: 'note',
  name: 'Add note',
  inputSchema: z.object({ text: z.string().meta({ title: 'Text' }) }),
  run: async () => null,
});
const dashboard: DashboardJson = {
  version: 2,
  title: 'Notes',
  layout: { lg: [{ i: 'form-1', x: 0, y: 0, w: 4, h: 4 }] },
  widgets: [{ id: 'form-1', type: 'form', queries: [], options: { action: 'note' } }],
};

async function show(props: Partial<DashboardProps>) {
  const { Dashboard } = await import('../Dashboard');
  const { formWidget } = await import('../form-widget');
  render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[kpi, formWidget]}
      dataSources={[revenue]}
      actions={[action]}
      {...props}
    />,
  );
  return userEvent.setup();
}

/** Opens the wizard and walks a KPI to its settings step, past every generated field. */
async function walkWizard(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Add widget' }));
  const dialog = await screen.findByRole('dialog', { name: 'Add a widget' });
  await user.click(within(dialog).getByRole('radio', { name: 'KPI' }));
  await user.click(within(dialog).getByRole('button', { name: 'Next' }));
  await user.type(await within(dialog).findByRole('textbox', { name: 'Store' }), 'a');
  await user.click(within(dialog).getByRole('button', { name: 'Next' }));
  await within(dialog).findByRole('textbox', { name: 'prefix' });
  return dialog;
}

describe('the host-input chunk', () => {
  it('is never loaded without inputComponents: not by a form tile, not by the wizard', async () => {
    const user = await show({ defaultMode: 'edit' });
    expect(await screen.findByRole('textbox', { name: 'Text' })).toBeInTheDocument();
    await walkWizard(user);
    expect(loads.count).toBe(0);
  });

  it('is not loaded by a form tile when no key matches one of its fields', async () => {
    await show({ inputComponents: { color: TextInput, number: TextInput as never } });
    const input = await screen.findByRole('textbox', { name: 'Text' });
    expect(input).not.toHaveAttribute('data-host');
    expect(loads.count).toBe(0);
  });

  it('is loaded once a field uses a host component', async () => {
    await show({ inputComponents: { text: TextInput } });
    const input = await screen.findByRole('textbox', { name: 'Text' });
    expect(input).toHaveAttribute('data-host', 'text');
    expect(loads.count).toBe(1);
  });
});
