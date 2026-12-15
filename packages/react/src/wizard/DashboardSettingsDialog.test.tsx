import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import { validateDashboard, type Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard, type DashboardProps } from '../Dashboard';
import { defaultLabels } from '../labels';
import { defineWidgetType } from '../widget-type';

const kpi = defineWidgetType({
  type: 'kpi',
  name: 'KPI',
  inputs: { primary: { shapes: ['scalar'] } },
  component: () => <p>kpi</p>,
});

const sales: DashboardJson = { version: 2, title: 'Sales', layout: { lg: [] }, widgets: [] };

function renderEditor(dashboard: DashboardJson = sales, props: Partial<DashboardProps> = {}) {
  const onChange = vi.fn();
  const onSave = vi.fn();
  render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[kpi]}
      dataSources={[]}
      defaultMode="edit"
      onChange={onChange}
      onSave={onSave}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      {...props}
    />,
  );
  return { onChange, onSave, user: userEvent.setup() };
}

const settingsButton = () => screen.getByRole('button', { name: 'Dashboard settings' });

async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(settingsButton());
  return within(await screen.findByRole('dialog', { name: 'Dashboard settings' }));
}

describe('the dashboard settings dialog', () => {
  it('sits between Add widget and Cancel in the toolbar', () => {
    renderEditor();
    const names = screen.getAllByRole('button').map((button) => button.textContent || button.title);
    expect(names).toEqual([
      'Undo',
      'Redo',
      'Add widget',
      'Edit filters',
      'Dashboard settings',
      'Cancel',
      'Save',
    ]);
  });

  it('is there without widget types or a title', async () => {
    const { user } = renderEditor(
      { version: 2, layout: { lg: [] }, widgets: [] },
      { widgetTypes: [] },
    );
    expect(screen.queryByRole('button', { name: 'Add widget' })).not.toBeInTheDocument();
    const dialog = await openSettings(user);
    expect(dialog.getByLabelText('Title')).toHaveValue('');
    expect(dialog.getByLabelText('Auto-refresh')).toHaveValue('');
  });

  it('shows the current settings and describes the interval picker', async () => {
    const { user } = renderEditor({ ...sales, refreshInterval: 300 });
    const dialog = await openSettings(user);
    expect(dialog.getByLabelText('Title')).toHaveValue('Sales');
    expect(dialog.getByLabelText('Title').closest('form')).toHaveAttribute('novalidate');
    const select = dialog.getByLabelText('Auto-refresh');
    expect(select).toHaveValue('300');
    expect(select).toHaveAccessibleDescription(defaultLabels.autoRefreshHelp);
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      'Off',
      'Every 10 seconds',
      'Every 30 seconds',
      'Every minute',
      'Every 5 minutes',
      'Every 15 minutes',
      'Every 30 minutes',
      'Every hour',
    ]);
  });

  it('applies both fields as one change that undo takes back', async () => {
    const { user, onChange, onSave } = renderEditor();
    const dialog = await openSettings(user);
    await user.clear(dialog.getByLabelText('Title'));
    await user.type(dialog.getByLabelText('Title'), '  Store overview ');
    await user.selectOptions(dialog.getByLabelText('Auto-refresh'), 'Every minute');
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Store overview' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Store overview' })).toBeInTheDocument();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    expect(screen.getByText('Dashboard settings updated')).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({
      ...sales,
      title: 'Store overview',
      refreshInterval: 60,
    });

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('heading', { name: 'Sales' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Redo' }));

    await user.click(screen.getByRole('button', { name: 'Save' }));
    const saved = onSave.mock.lastCall![0] as DashboardJson;
    expect(saved).toEqual({ ...sales, title: 'Store overview', refreshInterval: 60 });
    expect(validateDashboard(saved).ok).toBe(true);
  });

  it('opens from the keyboard and saves with Enter in the title field', async () => {
    const { user, onChange } = renderEditor();
    settingsButton().focus();
    await user.keyboard('{Enter}');
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('Title'), ' 2026{Enter}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith({ ...sales, title: 'Sales 2026' });
  });

  it('removes the keys when the title is cleared and auto-refresh is turned off', async () => {
    const { user, onChange } = renderEditor({
      ...sales,
      refreshInterval: 30,
      appMeta: 1,
    } as DashboardJson);
    const dialog = await openSettings(user);
    await user.clear(dialog.getByLabelText('Title'));
    await user.selectOptions(dialog.getByLabelText('Auto-refresh'), 'Off');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    const draft = onChange.mock.lastCall![0] as DashboardJson;
    expect(draft).toEqual({ version: 2, layout: { lg: [] }, widgets: [], appMeta: 1 });
    expect(Object.keys(draft)).not.toContain('title');
    expect(Object.keys(draft)).not.toContain('refreshInterval');
  });

  it('changes nothing on Cancel or when the dialog is closed', async () => {
    const { user, onChange } = renderEditor();
    let dialog = await openSettings(user);
    await user.type(dialog.getByLabelText('Title'), ' typed');
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Reopening starts from the saved title, not from what was typed.
    dialog = await openSettings(user);
    expect(dialog.getByLabelText('Title')).toHaveValue('Sales');
    await user.type(dialog.getByLabelText('Title'), ' again');
    // What the browser does on Escape.
    screen.getByRole<HTMLDialogElement>('dialog').close();

    expect(await screen.findByRole('heading', { name: 'Sales' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    expect(screen.queryByText('Dashboard settings updated')).not.toBeInTheDocument();
  });

  it('treats a save with nothing changed as a cancel', async () => {
    const { user, onChange } = renderEditor();
    const dialog = await openSettings(user);
    await user.type(dialog.getByLabelText('Title'), '   ');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(screen.queryByText('Dashboard settings updated')).not.toBeInTheDocument();
  });

  it('offers an interval that is not a preset and keeps it through a save', async () => {
    const { user, onChange } = renderEditor({ ...sales, refreshInterval: 45 });
    const dialog = await openSettings(user);
    const select = dialog.getByLabelText('Auto-refresh');
    expect(select).toHaveValue('45');
    expect(
      within(select)
        .getAllByRole('option')
        .slice(2, 5)
        .map((option) => option.textContent),
    ).toEqual(['Every 30 seconds', 'Every 45 seconds', 'Every minute']);
    await user.type(dialog.getByLabelText('Title'), ' EU');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenLastCalledWith({ ...sales, title: 'Sales EU', refreshInterval: 45 });
  });

  it('takes its strings from labels', async () => {
    const { user } = renderEditor(sales, {
      labels: {
        dashboardSettings: 'Paramètres',
        dashboardTitle: 'Titre',
        autoRefresh: 'Actualisation',
        autoRefreshHelp: 'Aide',
        autoRefreshOff: 'Jamais',
        autoRefreshEvery: (seconds) => `Toutes les ${seconds} s`,
        dashboardSettingsUpdated: 'Paramètres mis à jour',
        save: 'Enregistrer',
        cancel: 'Annuler',
      },
    });
    const button = screen.getByRole('button', { name: 'Paramètres' });
    expect(button).toHaveAttribute('title', 'Paramètres');
    await user.click(button);
    const dialog = within(await screen.findByRole('dialog', { name: 'Paramètres' }));
    expect(dialog.getByRole('heading', { name: 'Paramètres' })).toBeInTheDocument();
    expect(dialog.getByLabelText('Titre')).toBeInTheDocument();
    const select = dialog.getByLabelText('Actualisation');
    expect(select).toHaveAccessibleDescription('Aide');
    expect(within(select).getByRole('option', { name: 'Jamais' })).toBeInTheDocument();
    await user.selectOptions(select, 'Toutes les 10 s');
    expect(dialog.getByRole('button', { name: 'Annuler' })).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByText('Paramètres mis à jour')).toBeInTheDocument();
  });

  it('is disabled while the dashboard is saving', async () => {
    const onSave = vi.fn(() => new Promise<void>(() => {}));
    const { user } = renderEditor(sales, { onSave });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(settingsButton()).toBeDisabled();
  });

  it('closes when editing stops and stays closed when it starts again', async () => {
    const { user } = renderEditor(sales, { defaultMode: 'view' });
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await openSettings(user);
    // The page behind a modal dialog is inert in a browser, but a host app can still end
    // editing. Here the toolbar's Cancel, the first of the two in the document, stands in.
    await user.click(screen.getAllByRole('button', { name: 'Cancel' })[0]!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('button', { name: 'Dashboard settings' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('applies the draft interval to the tiles while still editing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const query = vi.fn(async () => ({ value: 1 }));
      const dashboard: DashboardJson = {
        ...sales,
        layout: { lg: [{ i: 'a', x: 0, y: 0, w: 4, h: 2 }] },
        widgets: [{ id: 'a', type: 'kpi', queries: [{ slot: 'primary', dataSourceId: 's' }] }],
      };
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderEditor(dashboard, {
        dataSources: [{ id: 's', name: 'S', returns: 'scalar', query }],
      });
      const dialog = await openSettings(user);
      await user.selectOptions(dialog.getByLabelText('Auto-refresh'), 'Every 10 seconds');
      await user.click(dialog.getByRole('button', { name: 'Save' }));
      const before = query.mock.calls.length;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(query.mock.calls.length).toBeGreaterThan(before);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('defaultLabels.autoRefreshEvery', () => {
  it.each([
    [5, 'Every 5 seconds'],
    [45, 'Every 45 seconds'],
    [60, 'Every minute'],
    [90, 'Every 90 seconds'],
    [120, 'Every 2 minutes'],
    [3600, 'Every hour'],
    [7200, 'Every 2 hours'],
  ])('%i seconds reads "%s"', (seconds, text) => {
    expect(defaultLabels.autoRefreshEvery(seconds)).toBe(text);
  });
});
