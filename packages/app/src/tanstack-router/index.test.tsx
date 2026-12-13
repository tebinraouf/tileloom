import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import { defineApp } from '../app';
import { defineEntity } from '../entity';
import { runPlan } from '../plan';
import { AppProvider, AppView } from '../react';
import { defineCatalog } from '../spec';
import { useTanStackRouter } from '.';

const notes = [
  { id: 'n1', title: 'First', ownerId: '7' },
  { id: 'n2', title: 'Second', ownerId: '8' },
];

const app = defineApp(
  defineCatalog({
    entities: {
      note: defineEntity({
        name: 'Note',
        plural: 'Notes',
        fields: z.object({ id: z.string(), title: z.string(), ownerId: z.string() }),
        title: 'title',
        source: {
          list: async (plan) => runPlan(notes, plan),
          get: async (id) => notes.find((note) => note.id === id) ?? null,
        },
      }),
    },
  }),
  {
    title: 'Notes',
    state: { owner: { type: 'text', label: 'Owner', scope: 'app', url: true } },
    resources: {
      notes: {
        entity: 'note',
        list: { columns: ['title'], where: { ownerId: { $state: 'owner' } } },
        detail: { fields: ['title'] },
      },
    },
    nav: ['notes'],
  },
);

function Root() {
  return (
    <AppProvider app={app} router={useTanStackRouter()} queryClient={new QueryClient()}>
      <AppView />
    </AppProvider>
  );
}

describe('useTanStackRouter', () => {
  it('reads the path and the search as strings, and navigates through the router', async () => {
    const history = createMemoryHistory({ initialEntries: ['/notes?owner=7'] });
    const router = createRouter({ routeTree: createRootRoute({ component: Root }), history });
    render(<RouterProvider router={router} />);
    // `7` stays the string the filter compares with, not the number TanStack's parser makes.
    expect(await screen.findByRole('link', { name: 'First' })).toHaveAttribute(
      'href',
      '/notes/n1?owner=7',
    );
    expect(screen.queryByRole('link', { name: 'Second' })).toBeNull();

    const user = userEvent.setup();
    await user.clear(screen.getByLabelText('Owner'));
    await waitFor(() => expect(history.location.search).toBe('?owner='));
    expect(await screen.findByRole('link', { name: 'Second' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Second' }));
    expect(await screen.findByRole('heading', { name: 'Second' })).toBeInTheDocument();
    expect(history.location.pathname).toBe('/notes/n2');
  });
});
