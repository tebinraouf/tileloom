import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Dashboard as DashboardJson } from '@tileloom/core';
import { Dashboard } from '../Dashboard';

// What a dropped connection does to the dialog's chunk: the import rejects.
vi.mock('./EditFiltersDialog', () => {
  throw new Error('offline');
});

const sales: DashboardJson = { version: 2, title: 'Sales', layout: { lg: [] }, widgets: [] };
const failed = "Couldn't open the filter editor. Check your connection and try again.";
const filtersButton = () => screen.getByRole('button', { name: 'Edit filters' });

describe('when the Edit filters dialog cannot be downloaded', () => {
  it('says so in the toolbar, keeps focus on the button and retries on the next press', async () => {
    const user = userEvent.setup();
    render(<Dashboard dashboard={sales} widgetTypes={[]} dataSources={[]} defaultMode="edit" />);
    await user.click(filtersButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(failed);
    expect(screen.queryByRole('dialog', { name: 'Edit filters' })).toBeNull();
    expect(filtersButton()).toHaveFocus();
    expect(filtersButton()).not.toHaveAttribute('aria-busy');

    // The message goes while the next try is under way.
    fireEvent.click(filtersButton());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(filtersButton()).toHaveAttribute('aria-busy', 'true');
    expect(await screen.findByRole('alert')).toHaveTextContent(failed);
  });

  it('clears the message when editing stops', async () => {
    const user = userEvent.setup();
    render(<Dashboard dashboard={sales} widgetTypes={[]} dataSources={[]} defaultMode="edit" />);
    await user.click(filtersButton());
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lets a failed save have the message slot', async () => {
    const user = userEvent.setup();
    render(
      <Dashboard
        dashboard={sales}
        widgetTypes={[]}
        dataSources={[]}
        defaultMode="edit"
        onSave={() => Promise.reject(new Error('nope'))}
        labels={{ editFiltersFailed: 'No filter editor' }}
      />,
    );
    await user.click(filtersButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('No filter editor');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Couldn't save/)).toHaveAttribute('role', 'alert');
    expect(screen.queryByText('No filter editor')).toBeNull();
  });
});
