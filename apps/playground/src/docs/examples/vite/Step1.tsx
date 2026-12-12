import { Dashboard } from '@tileloom/react';
import { kpi } from '@tileloom/widgets';
import { line } from '@tileloom/widgets/line';
import '@tileloom/react/styles.css';
import { starter } from './dashboard';
import { itemsPerDay, revenue } from './sales';

// Defined once, outside the component, so the dashboard isn't handed new arrays on every render.
const widgetTypes = [kpi, line];
const dataSources = [revenue, itemsPerDay];

export default function App() {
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
