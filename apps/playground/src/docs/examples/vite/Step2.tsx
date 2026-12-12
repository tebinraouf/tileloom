import { useState } from 'react';
import { Dashboard, loadDashboard, type DashboardJson } from '@tileloom/react';
import { kpi } from '@tileloom/widgets';
import { bar } from '@tileloom/widgets/bar';
import { line } from '@tileloom/widgets/line';
import '@tileloom/react/styles.css';
import { starter } from './dashboard';
import { itemsPerDay, revenue } from './sales';

const KEY = 'sales-dashboard';

const widgetTypes = [kpi, line, bar];
const dataSources = [revenue, itemsPerDay];

// Saved JSON is checked before it is shown. Anything that isn't a valid dashboard is dropped
// and the starter is used.
function readSaved(): DashboardJson {
  try {
    const result = loadDashboard(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    return result.ok ? result.dashboard : starter;
  } catch {
    return starter;
  }
}

export default function App() {
  const [saved, setSaved] = useState(readSaved);

  // If this throws, tileloom stays in edit mode and tells the user their changes are still there.
  function save(next: DashboardJson) {
    localStorage.setItem(KEY, JSON.stringify(next));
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
