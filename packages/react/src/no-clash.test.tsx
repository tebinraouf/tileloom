// tileloom's `cn` joins classes and doesn't merge them (decision 198). When two classes set the
// same property, the one later in styles.css wins, whatever the order in the class attribute. So
// no element may carry two clashing classes: this renders the states that combine classes and
// checks that tailwind-merge, the merge `cn` used to run, would drop none of them.
import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import { extendTailwindMerge } from 'tailwind-merge';
import * as z from 'zod';
import {
  bind,
  defineDataSource,
  type Dashboard as DashboardJson,
  type DashboardVariable,
} from '@tileloom/core';
import { defineAction } from '@tileloom/core/actions';
import { Dashboard, type DashboardProps } from './Dashboard';
import { formWidget } from './form-widget';
import { defineWidgetType } from './widget-type';

const twMerge = extendTailwindMerge({ prefix: 'tl' });

/** Each element under `document.body` whose `tl:` classes tailwind-merge would thin out. */
function clashes() {
  const elements = [...document.body.querySelectorAll('[class*="tl:"]')];
  // Guards against checking an empty page.
  expect(elements.length).toBeGreaterThan(10);
  return elements.flatMap((element) => {
    const classes = element.getAttribute('class')!.split(/\s+/).filter(Boolean);
    const kept = new Set(twMerge(classes.join(' ')).split(' '));
    const dropped = classes.filter((name) => !kept.has(name));
    return dropped.length === 0
      ? []
      : [`<${element.tagName.toLowerCase()} class="${classes.join(' ')}"> loses ${dropped}`];
  });
}

const kpi = defineWidgetType({
  type: 'kpi',
  name: 'KPI',
  description: 'One number',
  inputs: { primary: { shapes: ['scalar'] } },
  component: () => <p>kpi</p>,
});

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  query: async () => ({ value: 1 }),
});

const order = defineAction({
  id: 'create-order',
  name: 'Create order',
  inputSchema: z.object({
    storeId: z.string().meta({ title: 'Store' }),
    product: z.string().min(1).meta({ title: 'Product' }),
  }),
  // Never settles, so the form stays busy.
  run: () => new Promise<null>(() => {}),
});

const variables: DashboardVariable[] = [
  // Choices that lines of text can't hold are read-only in Edit filters.
  {
    name: 'region',
    type: 'select',
    label: 'Region',
    options: [{ value: 'a=b', label: 'Equals' }],
    default: 'a=b',
  },
  { name: 'q', type: 'text', label: 'Search' },
];

const dashboard: DashboardJson = {
  version: 2,
  title: 'Orders',
  variables,
  layout: {
    lg: [
      { i: 'form', x: 0, y: 0, w: 4, h: 6 },
      { i: 'count', x: 4, y: 0, w: 4, h: 2 },
    ],
  },
  widgets: [
    {
      id: 'form',
      type: 'form',
      title: 'New order',
      queries: [],
      options: { action: 'create-order', inputs: { storeId: bind('storeId') } } as never,
    },
    {
      id: 'count',
      type: 'kpi',
      title: 'Revenue',
      queries: [{ slot: 'primary', dataSourceId: 'revenue' }],
    },
  ],
};

function setup(props: Partial<DashboardProps> = {}) {
  render(
    <Dashboard
      dashboard={dashboard}
      widgetTypes={[kpi, formWidget]}
      dataSources={[revenue]}
      actions={[order]}
      context={{ storeId: 's1' }}
      onSave={() => {}}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      {...props}
    />,
  );
  return userEvent.setup();
}

describe('no element gets two clashing tl: classes', () => {
  it('in view mode: a bound form tile, busy, and filters with Reset unavailable', async () => {
    const user = setup();
    const form = await screen.findByRole('group', { name: 'Create order' });
    expect(within(form).getByLabelText('Store')).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Reset filters' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(clashes()).toEqual([]);

    await user.type(within(form).getByLabelText('Product'), 'tea');
    await user.click(within(form).getByRole('button', { name: 'Create order' }));
    await waitFor(() => expect(form).toHaveAttribute('aria-busy', 'true'));
    expect(clashes()).toEqual([]);
  });

  it('in edit mode, the add-widget wizard with a type chosen, and the settings', async () => {
    const user = setup({ defaultMode: 'edit' });
    await screen.findAllByRole('button', { name: /^Remove/ });
    expect(clashes()).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    const wizard = await screen.findByRole('dialog', { name: 'Add a widget' });
    await user.click(within(wizard).getByRole('radio', { name: /KPI/ }));
    expect(clashes()).toEqual([]);
    await user.click(within(wizard).getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Dashboard settings' }));
    await screen.findByRole('dialog', { name: 'Dashboard settings' });
    expect(clashes()).toEqual([]);
  });

  it('in Edit filters, with choices set in code and no room for another filter', async () => {
    const more = Array.from({ length: 48 }, (_, index): DashboardVariable => ({
      name: `f${index}`,
      type: 'text',
    }));
    const user = setup({
      defaultMode: 'edit',
      dashboard: { ...dashboard, variables: [...variables, ...more] },
    });
    await user.click(screen.getByRole('button', { name: 'Edit filters' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit filters' });
    expect(within(dialog).getByLabelText('Choices')).toHaveAttribute('readonly');
    expect(within(dialog).getByRole('button', { name: 'Add filter' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(clashes()).toEqual([]);
  });
});

// Each element below used to get a clashing pair that the merge thinned out. It now gets the
// classes the merge kept, chosen where it's rendered.
describe('the elements that used to rely on the merge', () => {
  it('fill a read-only input, and only a read-only one, with the muted colour', async () => {
    setup();
    const form = await screen.findByRole('group', { name: 'Create order' });
    expect(within(form).getByLabelText('Store')).toHaveClass('tl:bg-muted');
    expect(within(form).getByLabelText('Store')).not.toHaveClass('tl:bg-transparent');
    expect(within(form).getByLabelText('Product')).toHaveClass('tl:bg-transparent');
    expect(within(form).getByLabelText('Product')).not.toHaveClass('tl:bg-muted');
  });

  it('give primary buttons no accent hover', async () => {
    setup({ defaultMode: 'edit' });
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toHaveClass('tl:bg-primary', 'tl:hover:bg-primary', 'tl:hover:opacity-90');
    expect(save).not.toHaveClass('tl:hover:bg-accent', 'tl:hover:text-accent-foreground');
  });

  it('give Reset filters a hover fill only while it can reset', async () => {
    const user = setup();
    const reset = screen.getByRole('button', { name: 'Reset filters' });
    expect(reset).toHaveClass('tl:hover:bg-transparent', 'tl:hover:text-inherit');
    expect(reset).not.toHaveClass('tl:hover:bg-accent');
    await user.type(screen.getByLabelText('Search'), 'x');
    await waitFor(() => expect(reset).toHaveAttribute('aria-disabled', 'false'));
    expect(reset).toHaveClass('tl:hover:bg-accent', 'tl:hover:text-accent-foreground');
    expect(reset).not.toHaveClass('tl:hover:bg-transparent');
  });

  it('size the Edit filters buttons, and fill Add filter on hover only while there is room', async () => {
    const user = setup({ defaultMode: 'edit' });
    await user.click(screen.getByRole('button', { name: 'Edit filters' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit filters' }));
    const add = dialog.getByRole('button', { name: 'Add filter' });
    expect(add).toHaveClass('tl:px-3', 'tl:py-1.5', 'tl:hover:bg-accent');
    expect(add).not.toHaveClass('tl:px-2.5', 'tl:py-1', 'tl:hover:bg-transparent');
    const [remove] = dialog.getAllByRole('button', { name: 'Remove' });
    expect(remove).toHaveClass('tl:px-2.5', 'tl:py-1', 'tl:hover:bg-accent');
    expect(remove).not.toHaveClass('tl:px-3');
    // Choices typed as lines stay editable, and transparent.
    await user.click(add);
    await user.selectOptions(dialog.getAllByLabelText('Type').at(-1)!, 'select');
    expect(dialog.getAllByLabelText('Choices').at(-1)).toHaveClass('tl:bg-transparent');
    expect(dialog.getAllByLabelText('Choices')[0]).toHaveClass('tl:bg-muted');
  });

  it('outline only the chosen widget type in the wizard', async () => {
    const user = setup({ defaultMode: 'edit' });
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
    const wizard = within(await screen.findByRole('dialog', { name: 'Add a widget' }));
    await user.click(wizard.getByRole('radio', { name: /KPI/ }));
    const chosen = wizard.getByRole('radio', { name: /KPI/ }).closest('label')!;
    const other = wizard.getByRole('radio', { name: /Form/ }).closest('label')!;
    expect(chosen).toHaveClass('tl:border-foreground/60', 'tl:bg-accent');
    expect(chosen).not.toHaveClass('tl:border-border');
    expect(other).toHaveClass('tl:border-border');
    expect(other).not.toHaveClass('tl:border-foreground/60', 'tl:bg-accent');
  });

  it("turns a tile's Remove red on hover, over the accent fill", async () => {
    setup({ defaultMode: 'edit' });
    const [remove] = await screen.findAllByRole('button', { name: /^Remove/ });
    expect(remove).toHaveClass('tl:hover:bg-accent', 'tl:hover:text-destructive');
    expect(remove).not.toHaveClass('tl:hover:text-accent-foreground');
  });
});
