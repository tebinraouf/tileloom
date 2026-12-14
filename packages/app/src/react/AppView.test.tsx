import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import * as z from 'zod';
import { defineApp, type App } from '../app';
import { defineAction, defineEntity, type EntitySource } from '../entity';
import { runPlan } from '../plan';
import { defineCatalog } from '../spec';
import { AppView, useBrowserRouter } from './AppView';
import { addWidget, createDashboard } from '@tileloom/react';
import { localStorageAdapter } from '../storage';
import type { AppDashboards } from './extensions';
import { AppProvider, type AppRouter, type Location } from './provider';

type User = { id: string; name: string };
type Deal = {
  id: string;
  name: string;
  ownerId: string;
  stage: 'Open' | 'Won';
  amount: number;
  closeDate: string;
  hot?: boolean;
};

function memorySource<Row extends { id: string }>(rows: Row[]): EntitySource<Row> {
  return {
    list: async (plan) => runPlan(rows, plan, ['name' as keyof Row]),
    get: async (id) => rows.find((row) => row.id === id) ?? null,
    create: async (input) => {
      const row = { ...input, id: `new${rows.length}` } as Row;
      rows.push(row);
      return row;
    },
    update: async (id, patch) =>
      Object.assign(
        rows.find((row) => row.id === id)!,
        patch,
      ),
  };
}

let failAction = false;

function setup({ dealSource }: { dealSource?: Partial<EntitySource<Deal>> } = {}) {
  const users: User[] = [
    { id: 'u1', name: 'Ada' },
    { id: 'u2', name: 'Bo' },
  ];
  const deals: Deal[] = Array.from({ length: 30 }, (_, i) => ({
    id: `d${i}`,
    name: `Deal ${String(i).padStart(2, '0')}`,
    ownerId: i % 2 ? 'u2' : 'u1',
    stage: i % 3 ? 'Open' : 'Won',
    amount: i * 100,
    closeDate: '2026-03-01',
  }));
  const deal = defineEntity({
    name: 'Deal',
    plural: 'Deals',
    fields: z.object({
      id: z.string(),
      name: z.string().min(1),
      ownerId: z.string().meta({ ref: 'user' }),
      stage: z.enum(['Open', 'Won']),
      amount: z.number().meta({ format: 'currency' }),
      closeDate: z.iso.date(),
      hot: z.boolean().optional(),
    }),
    title: 'name',
    search: ['name'],
    source: { ...memorySource(deals), ...dealSource },
  });
  const markWon = defineAction(deal, {
    label: 'Mark as won',
    description: 'Closes a deal as won.',
    changes: [],
    optimistic: () => ({ stage: 'Won' }),
    allows: (record) => record.stage !== 'Won',
    run: async (record) => {
      if (failAction) throw new Error('Could not close it.');
      Object.assign(
        deals.find((row) => row.id === record.id)!,
        { stage: 'Won' },
      );
    },
  });
  const catalog = defineCatalog({
    entities: {
      user: defineEntity({
        name: 'User',
        plural: 'Users',
        fields: z.object({ id: z.string(), name: z.string() }),
        title: 'name',
        source: memorySource(users),
      }),
      deal,
    },
    blocks: { hello: { description: 'Says hello.', props: z.object({ to: z.string() }) } },
    actions: { markWon },
  });
  const app = defineApp(catalog, {
    title: 'Test CRM',
    state: {
      owner: { type: 'record', entity: 'user', label: 'Owner', scope: 'app', url: true },
      stage: {
        type: 'select',
        label: 'Stage',
        scope: 'page',
        options: [
          { value: 'Open', label: 'Open' },
          { value: 'Won', label: 'Won' },
        ],
      },
    },
    resources: {
      deals: {
        entity: 'deal',
        list: {
          columns: ['name', 'ownerId', 'stage', 'amount'],
          where: { ownerId: { $state: 'owner' }, stage: { $state: 'stage' } },
          sort: ['name'],
          search: true,
          pageSize: 10,
        },
        detail: {
          fields: ['name', 'ownerId', 'stage', 'amount', 'closeDate', 'hot'],
          actions: ['markWon'],
        },
        form: { fields: ['name', 'ownerId', 'stage', 'amount', 'closeDate', 'hot'] },
      },
      users: {
        entity: 'user',
        list: { columns: ['name'] },
        detail: {
          fields: ['name'],
          related: [{ entity: 'deal', by: 'ownerId', columns: ['name', 'amount'] }],
        },
      },
    },
    pages: {
      hello: { path: '/hello', title: 'Hello', view: { block: 'hello', props: { to: 'you' } } },
      board: {
        path: '/',
        title: 'Board',
        view: { dashboard: 'board', editable: true, filtersInUrl: true },
      },
    },
    nav: ['board', 'deals', 'users', 'hello'],
  });
  return { app, deals };
}

const latest: { router?: AppRouter } = {};

function MemoryApp({
  app,
  start,
  context,
  dashboards,
}: {
  app: ReturnType<typeof setup>['app'];
  start: Location;
  context?: Record<string, unknown>;
  dashboards?: AppDashboards;
}) {
  const [location, setLocation] = useState<Location>(start);
  const router: AppRouter = {
    path: location.path,
    search: location.search ?? {},
    navigate: (to) => setLocation({ path: to.path, search: to.search ?? {} }),
  };
  useEffect(() => {
    latest.router = router;
  });
  return (
    <AppProvider
      app={app}
      router={router}
      context={context}
      dashboards={dashboards}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      blocks={{ hello: ({ to }: { to: string }) => <p>Hello, {to}</p> }}
    >
      <AppView />
    </AppProvider>
  );
}

const rowNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0]!.textContent);

describe('AppView', () => {
  it('lists records a page at a time, sorted, with referenced titles', async () => {
    const { app } = setup();
    render(<MemoryApp app={app} start={{ path: '/deals' }} />);
    expect(await screen.findByRole('link', { name: 'Deal 00' })).toHaveAttribute(
      'href',
      '/deals/d0',
    );
    expect(rowNames()).toHaveLength(10);
    expect(screen.getByText('1–10 of 30')).toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: 'Ada' })).not.toHaveLength(0);
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    // Browsers center a th whose parent's text-align is `start`, so the th must set it itself.
    for (const header of screen.getAllByRole('columnheader')) {
      expect(header).toHaveClass('tl:text-start');
    }

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('link', { name: 'Deal 10' });
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /Amount/ }));
    await waitFor(() => expect(rowNames()[0]).toBe('Deal 00'));
    await user.click(screen.getByRole('button', { name: /Amount/ }));
    await waitFor(() => expect(rowNames()[0]).toBe('Deal 29'));
    expect(screen.getByText('$2,900')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Amount/ }));
    await waitFor(() => expect(rowNames()[0]).toBe('Deal 00'));
  });

  it('filters by shared state in the URL and on the page, and searches', async () => {
    const { app } = setup();
    render(<MemoryApp app={app} start={{ path: '/deals', search: { owner: 'u2' } }} />);
    await waitFor(() => expect(screen.getByText('1–10 of 15')).toBeInTheDocument());
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Stage'), 'Won');
    await waitFor(() =>
      expect(rowNames()).toEqual(['Deal 03', 'Deal 09', 'Deal 15', 'Deal 21', 'Deal 27']),
    );

    await user.selectOptions(screen.getByRole('combobox', { name: 'Owner' }), '');
    expect(latest.router!.search).toEqual({ owner: '' });
    await waitFor(() => expect(rowNames()).toHaveLength(10));

    await user.type(screen.getByLabelText('Search'), 'Deal 1');
    await waitFor(() => expect(rowNames()).toEqual(['Deal 12', 'Deal 15', 'Deal 18']));
    await user.clear(screen.getByLabelText('Search'));
    await user.type(screen.getByLabelText('Search'), 'zzz');
    expect(await screen.findByText('No deals match.')).toBeInTheDocument();
  });

  it('defaults a record state to a context value and carries it across pages, not page state', async () => {
    const { app } = setup();
    // The owner's default comes from the host; the user list keeps the app-wide owner in links.
    const withDefault = {
      ...app,
      state: {
        ...app.state,
        owner: { ...app.state.owner!, default: { $ctx: 'userId' } } as App['state'][string],
      },
    };
    render(<MemoryApp app={withDefault} start={{ path: '/deals' }} context={{ userId: 'u1' }} />);
    await waitFor(() => expect(screen.getByText('1–10 of 15')).toBeInTheDocument());
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Owner' }), 'u2');
    await user.click(screen.getByRole('link', { name: 'Users' }));
    expect(latest.router!.search).toEqual({ owner: 'u2' });
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('aria-current', 'page');
    // The page's `a {}` rule no longer reaches nav links (decision 194), so they set their own.
    for (const name of ['Users', 'Deals']) {
      expect(screen.getByRole('link', { name })).toHaveClass('tl:text-inherit', 'tl:no-underline');
    }
  });

  it('shows a record with its related records, and edits it', async () => {
    const { app, deals } = setup();
    render(<MemoryApp app={app} start={{ path: '/users/u1' }} />);
    expect(await screen.findByRole('heading', { name: 'Ada' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Deals' })).toBeInTheDocument();
    await screen.findByRole('link', { name: 'Deal 00' });
    expect(screen.getByText('1–10 of 15')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('link', { name: 'Deal 00' }));
    expect(await screen.findByRole('heading', { name: 'Deal 00' })).toBeInTheDocument();
    expect(screen.getByText('Mar 1, 2026')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Edit' }));

    const name = await screen.findByLabelText('Name');
    await user.clear(name);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('Name is required.');

    await user.type(name, 'Renamed');
    await user.clear(screen.getByLabelText('Amount'));
    await user.type(screen.getByLabelText('Amount'), '1234');
    await user.selectOptions(screen.getByLabelText('Hot'), 'true');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('heading', { name: 'Renamed' })).toBeInTheDocument();
    expect(deals[0]).toMatchObject({ name: 'Renamed', amount: 1234, hot: true });
    expect(screen.getByText('$1,234')).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
  });

  it('creates a record, and shows a source error without losing the form', async () => {
    let fail = true;
    const { app, deals } = setup({
      dealSource: {
        create: async (input) => {
          if (fail) throw new Error('The server said no.');
          const row = { ...input, id: 'made' } as Deal;
          deals.push(row);
          return row;
        },
      },
    });
    render(<MemoryApp app={app} start={{ path: '/deals' }} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: 'New deal' }));
    await user.type(await screen.findByLabelText('Name'), 'Fresh');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Owner' }), 'u2');
    await user.selectOptions(screen.getByLabelText('Stage'), 'Open');
    await user.type(screen.getByLabelText('Amount'), '50');
    await user.type(screen.getByLabelText('Close date'), '2026-05-02');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The server said no.');
    expect(screen.getByLabelText('Name')).toHaveValue('Fresh');

    fail = false;
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('heading', { name: 'Fresh' })).toBeInTheDocument();
    expect(latest.router!.path).toBe('/deals/made');
  });

  it('hides what the user may not do, and rolls back a failed edit', async () => {
    const { app, deals } = setup({
      dealSource: {
        allows: (operation, context) => operation !== 'create' && context.role === 'manager',
        update: vi.fn(async () => {
          throw new Error('Conflict');
        }),
      },
    });
    const { unmount } = render(
      <MemoryApp app={app} start={{ path: '/deals' }} context={{ role: 'viewer' }} />,
    );
    await screen.findByRole('link', { name: 'Deal 00' });
    expect(screen.queryByRole('link', { name: 'New deal' })).toBeNull();
    unmount();

    render(
      <MemoryApp app={app} start={{ path: '/deals/d1/edit' }} context={{ role: 'manager' }} />,
    );
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Name'), '!');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Conflict');
    expect(deals[1]!.name).toBe('Deal 01');
  });

  it('runs an action, showing its change at once and rolling it back if it fails', async () => {
    const { app, deals } = setup();
    failAction = true;
    render(<MemoryApp app={app} start={{ path: '/deals/d1' }} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Mark as won' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not close it.');
    expect(screen.getByText('Open')).toBeInTheDocument();

    failAction = false;
    await user.click(screen.getByRole('button', { name: 'Mark as won' }));
    expect(await screen.findByText('Won')).toBeInTheDocument();
    await waitFor(() => expect(deals[1]!.stage).toBe('Won'));
    // `allows` hides the action once the deal is won.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Mark as won' })).toBeNull());
  });

  it('renders blocks, explains a missing dashboard setup, and answers unknown paths', async () => {
    const { app } = setup();
    render(<MemoryApp app={app} start={{ path: '/hello' }} />);
    expect(screen.getByText('Hello, you')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('link', { name: 'Board' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('pass dashboards to AppProvider');
    latest.router!.navigate({ path: '/nowhere' });
    expect(await screen.findByText("There's no page at /nowhere.")).toBeInTheDocument();
    latest.router!.navigate({ path: '/deals/none' });
    expect(await screen.findByText("This deal doesn't exist.")).toBeInTheDocument();
    latest.router!.navigate({ path: '/deals/none/edit' });
    expect(await screen.findByText("This record doesn't exist.")).toBeInTheDocument();
  });

  it('loads a dashboard page from storage and saves it there', async () => {
    const { app } = setup();
    const save = vi.fn<NonNullable<AppDashboards['save']>>(async () => {});
    const load = vi.fn(async () => createDashboard('Pipeline'));
    render(
      <MemoryApp
        app={app}
        start={{ path: '/' }}
        context={{ userId: 'u1' }}
        dashboards={{ widgetTypes: [], dataSources: [], load, save }}
      />,
    );
    expect(await screen.findByRole('heading', { name: 'Board' })).toBeInTheDocument();
    expect(load).toHaveBeenCalledWith('board', { userId: 'u1' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('board', expect.objectContaining({ title: 'Pipeline' }), {
        userId: 'u1',
      }),
    );
  });

  it('keeps a dashboard page in a storage adapter, guards unsaved edits and reports conflicts', async () => {
    localStorage.clear();
    const { app } = setup();
    const storage = localStorageAdapter();
    const stored = addWidget(createDashboard('Board'), {
      type: 'note',
      title: 'Notes',
      queries: [],
    });
    await storage.save('board', stored, {});
    render(
      <MemoryApp
        app={app}
        start={{ path: '/' }}
        dashboards={{ widgetTypes: [], dataSources: [], storage }}
      />,
    );
    const user = userEvent.setup();
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Remove Notes' }));
    expect(unload()).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () =>
      expect(((await storage.load('board', {}))!.dashboard as { widgets: [] }).widgets).toEqual([]),
    );
    await waitFor(() => expect(unload()).toBe(false));

    // Someone else saves; this page's next save is refused and its edits stay.
    await storage.save('board', stored, {});
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/changed somewhere else/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it("keeps a dashboard's filters in the URL, apart from names the app state uses", async () => {
    const { app } = setup();
    const load = async () => ({
      ...createDashboard('Board'),
      variables: [
        { name: 'region', type: 'text' as const },
        { name: 'days', type: 'number' as const },
        { name: 'owner', type: 'text' as const, label: 'Owner filter' },
      ],
    });
    render(
      <MemoryApp
        app={app}
        start={{ path: '/', search: { region: 'EU', days: '7', owner: 'u1' } }}
        dashboards={{ widgetTypes: [], dataSources: [], load }}
      />,
    );
    const region = await screen.findByRole('textbox', { name: 'region' });
    expect(region).toHaveValue('EU');
    expect(screen.getByRole('spinbutton', { name: 'days' })).toHaveValue(7);
    expect(screen.getByRole('textbox', { name: 'Owner filter' })).toHaveValue('');
    const user = userEvent.setup();
    await user.clear(region);
    await user.type(region, 'US');
    await waitFor(() => expect(latest.router!.search).toMatchObject({ region: 'US', days: '7' }));
    expect(latest.router!.search.owner).toBe('u1');
  });

  it('shows a dashboard the server loaded without loading it again', async () => {
    const { app } = setup();
    const load = vi.fn(async () => createDashboard('Board'));
    render(
      <MemoryApp
        app={app}
        start={{ path: '/' }}
        dashboards={{
          widgetTypes: [],
          dataSources: [],
          load,
          initial: { board: { dashboard: createDashboard('From the server') } },
        }}
      />,
    );
    expect(await screen.findByText('From the server')).toBeInTheDocument();
    expect(load).not.toHaveBeenCalled();
  });

  it('starts an empty dashboard when storage has none saved', async () => {
    localStorage.clear();
    const { app } = setup();
    render(
      <MemoryApp
        app={app}
        start={{ path: '/' }}
        dashboards={{ widgetTypes: [], dataSources: [], storage: localStorageAdapter() }}
      />,
    );
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('shows why a dashboard did not load', async () => {
    const { app } = setup();
    const load = async () => {
      throw new Error('No such dashboard.');
    };
    render(
      <MemoryApp
        app={app}
        start={{ path: '/' }}
        dashboards={{ widgetTypes: [], dataSources: [], load }}
      />,
    );
    expect(await screen.findByText('No such dashboard.')).toBeInTheDocument();
  });

  it('runs on the browser history with useBrowserRouter', async () => {
    const { app } = setup();
    window.history.replaceState(null, '', '/crm/deals?owner=u1');
    function BrowserApp() {
      const router = useBrowserRouter('/crm');
      return (
        <AppProvider app={app} router={router}>
          <AppView />
        </AppProvider>
      );
    }
    render(<BrowserApp />);
    await waitFor(() => expect(screen.getByText('1–10 of 15')).toBeInTheDocument());
    const user = userEvent.setup();
    expect(screen.getByRole('link', { name: 'Board' })).toHaveAttribute('href', '/crm?owner=u1');
    await user.click(screen.getByRole('link', { name: 'Deal 00' }));
    expect(window.location.pathname + window.location.search).toBe('/crm/deals/d0?owner=u1');
    expect(await screen.findByRole('heading', { name: 'Deal 00' })).toBeInTheDocument();
    window.history.back();
    await screen.findByText('1–10 of 15');
  });
});
