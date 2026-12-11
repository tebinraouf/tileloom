import { useCallback, useMemo, useState } from 'react';
import {
  Dashboard,
  defineAction,
  defineDataSource,
  formWidget,
  loadDashboard,
  type DashboardJson,
} from '@tileloom/react';
import { kpi, list } from '@tileloom/widgets';
import { line } from '@tileloom/widgets/line';
import '@tileloom/react/styles.css';
import * as z from 'zod';
import {
  categorySchema,
  contextSchema,
  FIRST_DAY,
  LAST_DAY,
  logSaleInput,
} from '../../../../../../examples/vite/shared/catalog.ts';
import * as sales from '../../../../../../examples/vite/shared/sales.ts';
import { sessionFor, type User } from '../../../../../../examples/vite/shared/session.ts';
import { starterDashboard } from '../../../../../../examples/vite/shared/starter-dashboard.ts';

// The dashboard every example app runs, built from the examples' own `shared/` files. In an
// example the functions in `shared/sales.ts` run on the server and the page fetches the result.
// This page has no server, so the data sources below call them directly.

const USERS: Record<User['role'], User> = {
  manager: { id: 'demo-manager', name: 'Demo Manager', role: 'manager', storeId: 'harbor' },
  viewer: { id: 'demo-viewer', name: 'Demo Viewer', role: 'viewer', storeId: 'harbor' },
};

const params = z.object({
  storeId: contextSchema.shape.storeId,
  category: categorySchema.default('all').meta({ title: 'Category' }),
  from: z.string().default(FIRST_DAY).meta({ title: 'From date' }),
  to: z.string().default(LAST_DAY).meta({ title: 'To date' }),
});

const revenue = defineDataSource({
  id: 'revenue',
  name: 'Revenue',
  returns: 'scalar',
  paramsSchema: params,
  async query({ storeId, ...filters }) {
    const { total, previousTotal } = sales.revenue(storeId, filters);
    return { value: total, previous: previousTotal, unit: 'USD' };
  },
});

const itemsPerDay = defineDataSource({
  id: 'items-per-day',
  name: 'Items sold per day',
  returns: 'series',
  paramsSchema: params,
  async query({ storeId, ...filters }) {
    const { days } = sales.itemsPerDay(storeId, filters);
    return {
      x: { type: 'date' },
      series: [
        {
          key: 'items',
          label: 'Items sold',
          points: days.map((day): [string, number] => [day.date, day.items]),
        },
      ],
    };
  },
});

const topProducts = defineDataSource({
  id: 'top-products',
  name: 'Top products',
  returns: 'table',
  paramsSchema: params.extend({
    limit: z.number().int().min(1).max(6).default(5).meta({ title: 'Rows' }),
  }),
  async query({ storeId, limit, ...filters }) {
    const { products } = sales.topProducts(storeId, filters, limit);
    return {
      columns: [
        { key: 'product', label: 'Product', type: 'string' },
        { key: 'sold', label: 'Sold', type: 'number' },
      ],
      rows: products,
    };
  },
});

const logSale = defineAction({
  id: 'log-sale',
  name: 'Log a sale',
  description: "Adds a sale to your store's numbers.",
  inputSchema: logSaleInput,
  invalidates: ['revenue', 'items-per-day', 'top-products'],
  async run({ storeId, product, quantity }) {
    // The examples' servers take the store from the address and check it. So does this.
    sales.logSale(contextSchema.shape.storeId.parse(storeId), product, quantity);
  },
});

// Defined once, outside the component, so the dashboard isn't handed new arrays on every render.
const widgetTypes = [kpi, line, list, formWidget];
const dataSources = [revenue, itemsPerDay, topProducts];
const allActions = [logSale];
const labels = { unknownAction: () => "Your account can't use this form." };

export default function ExampleDashboard() {
  const [role, setRole] = useState<User['role']>('manager');
  // Where an example keeps a JSON file on its server, this page keeps the dashboard in state.
  const [saved, setSaved] = useState<DashboardJson>(starterDashboard);

  // What an example's server works out for the signed-in user and sends to the page.
  const session = useMemo(() => sessionFor(USERS[role]), [role]);
  const actions = useMemo(
    () => allActions.filter((action) => session.actions.includes(action.id)),
    [session],
  );
  const context = useMemo(() => ({ storeId: session.user.storeId }), [session]);

  const save = useCallback(async (next: DashboardJson) => {
    // The examples' servers check a dashboard with `loadDashboard` before they write it.
    const result = loadDashboard(next);
    if (!result.ok) throw new Error("That isn't a valid dashboard.");
    setSaved(result.dashboard);
  }, []);

  return (
    <div>
      <label>
        Signed in as{' '}
        <select value={role} onChange={(event) => setRole(event.target.value as User['role'])}>
          <option value="manager">Demo Manager (may edit and log sales)</option>
          <option value="viewer">Demo Viewer (may only look)</option>
        </select>
      </label>
      <p>
        {session.user.name} · {session.user.storeName}
      </p>
      <Dashboard
        // A new user is a new page load in the examples, so the dashboard starts again here too.
        key={role}
        dashboard={saved}
        widgetTypes={widgetTypes}
        dataSources={dataSources}
        actions={actions}
        context={context}
        contextSchema={contextSchema}
        canEdit={session.canEdit}
        onSave={save}
        labels={labels}
      />
    </div>
  );
}
