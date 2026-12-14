'use client';

import { Dashboard } from '@tileloom/react';
import { kpi } from '@tileloom/widgets';
import { line } from '@tileloom/widgets/line';
import { starter } from './dashboard';
import { itemsPerDay, revenue } from './sales';

// Data sources and widget types hold functions, and functions can't be passed from a server
// component. So they are imported here, on the client side of the boundary, once.
const widgetTypes = [kpi, line];
const dataSources = [revenue, itemsPerDay];

export function SalesDashboard() {
  return (
    <Dashboard
      dashboard={starter}
      widgetTypes={widgetTypes}
      dataSources={dataSources}
      // View only for now. Editing and saving come in the next step.
      canEdit={false}
    />
  );
}
