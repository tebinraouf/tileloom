'use client';

import { useState } from 'react';
import { Dashboard, type DashboardJson } from '@tileloom/react';
import { kpi } from '@tileloom/widgets';
import { bar } from '@tileloom/widgets/bar';
import { line } from '@tileloom/widgets/line';
import { itemsPerDay, revenue } from './sales';
import { saveDashboard } from './save-dashboard';

const widgetTypes = [kpi, line, bar];
const dataSources = [revenue, itemsPerDay];

export function SalesDashboard({ initial }: { initial: DashboardJson }) {
  // What the server sent, then whatever was saved last.
  const [saved, setSaved] = useState(initial);

  async function save(next: DashboardJson) {
    // Calls the server action: a POST to this page. If the server throws, this rejects, and
    // tileloom stays in edit mode and tells the user their changes are still there.
    await saveDashboard(next);
    setSaved(next);
  }

  return (
    <Dashboard
      dashboard={saved}
      widgetTypes={widgetTypes}
      dataSources={dataSources}
      onSave={save}
    />
  );
}
