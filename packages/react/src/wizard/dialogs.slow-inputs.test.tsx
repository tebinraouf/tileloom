import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { hostInputs } from '../test/host-inputs';

// Edit filters on a slow connection. Each test holds back one download until it lets it arrive:
// the host-input frame, or the wizard's chunk, which hands the dialog its field. Each loads the
// dashboard afresh, so a download one test let through is not already there in the next.

const dashboard: DashboardJson = {
  version: 2,
  title: 'Sales',
  variables: [{ name: 'q', type: 'text', label: 'Search' }],
  layout: { lg: [] },
  widgets: [],
};

/** A module that stays on its way until `arrive` is called. */
function heldBack(path: string) {
  let arrive!: () => void;
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  vi.doMock(path, async () => {
    await arrived;
    return vi.importActual(path);
  });
  return arrive;
}

async function show() {
  const { Dashboard } = await import('../Dashboard');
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
  return user;
}

/** Types into the open dialog's Label, lets the held-back download arrive, and types again. */
async function typeAcross(user: ReturnType<typeof userEvent.setup>, arrive: () => void) {
  const dialog = await screen.findByRole('dialog', { name: 'Edit filters' });
  const label = within(dialog).getByRole('textbox', { name: 'Label' });
  expect(label).not.toHaveAttribute('data-host');
  const type = within(dialog).getByRole('combobox', { name: 'Type' });
  expect(type.tagName).toBe('SELECT');
  await user.type(label, 'Find');

  await act(async () => {
    arrive();
    await vi.dynamicImportSettled();
  });
  // Typing renders the field again, now that the download is there.
  await user.type(label, 'er');
  expect(within(dialog).getByRole('textbox', { name: 'Label' })).toBe(label);
  expect(label).not.toHaveAttribute('data-host');
  expect(label).toHaveFocus();
  expect(label).toHaveValue('SearchFinder');
  // The Type dropdown on screen stays tileloom's too, and keeps working.
  await user.selectOptions(type, 'Dropdown');
  expect(within(dialog).getByRole('combobox', { name: 'Type' })).toBe(type);
  // A card added now gets the host's controls.
  await user.click(within(dialog).getByRole('button', { name: 'Add filter' }));
  const added = within(within(dialog).getAllByRole('group').at(-1)!);
  expect(added.getByRole('radiogroup', { name: 'Type' })).toHaveAttribute('data-host', 'select');
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

  await user.click(screen.getByRole('button', { name: 'Edit filters' }));
  const next = await screen.findByRole('dialog', { name: 'Edit filters' });
  expect(within(next).getByRole('textbox', { name: 'Label' })).toHaveAttribute('data-host', 'text');
  expect(within(next).getByRole('radiogroup', { name: 'Type' })).toHaveAttribute(
    'data-host',
    'select',
  );
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.doUnmock('./HostField');
  vi.doUnmock('./AddWidgetDialog');
});

it('keeps the inputs of an open dialog when the frame arrives, and uses it from the next opening', async () => {
  const arrive = heldBack('./HostField');
  const user = await show();
  // The wizard's chunk is there before the dialog opens, so the dialog's fields are its `Field`.
  await act(() => vi.dynamicImportSettled());
  await user.click(screen.getByRole('button', { name: 'Edit filters' }));
  await typeAcross(user, arrive);
});

it("keeps the inputs of an open dialog when the wizard's chunk arrives, and uses it from the next opening", async () => {
  const arrive = heldBack('./AddWidgetDialog');
  const user = await show();
  // The dialog opens before the wizard's chunk is there, so its fields are the built-in ones.
  await user.click(screen.getByRole('button', { name: 'Edit filters' }));
  await typeAcross(user, arrive);
});
