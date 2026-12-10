import { useState } from 'react';
import { Dashboard, type VariableValue } from '@tileloom/react';
import { kpi, table } from '@tileloom/widgets';
import { bar } from '@tileloom/widgets/bar';
import { line } from '@tileloom/widgets/line';
import '@tileloom/react/styles.css';
import { starter } from './dashboard';
import { orderCount, orderList, ordersPerDay } from './orders';

const KEY = 'orders-filters';

// Whatever comes back is checked against the declared variables by tileloom.
// A value that doesn't fit is ignored, and that filter starts at its default.
function readFilters(): Record<string, VariableValue> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}

export default function App() {
  const [saved, setSaved] = useState(starter);
  // Read once: `initialVariables` only counts when the dashboard mounts.
  const [initialVariables] = useState(readFilters);

  return (
    <Dashboard
      dashboard={saved}
      widgetTypes={[kpi, line, bar, table]}
      dataSources={[orderCount, ordersPerDay, orderList]}
      canEdit
      onSave={setSaved}
      initialVariables={initialVariables}
      onVariablesChange={(variables) => {
        localStorage.setItem(KEY, JSON.stringify(variables));
      }}
    />
  );
}
