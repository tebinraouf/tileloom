import { useState } from 'react';
import { Dashboard } from '@tileloom/react';
import { kpi, table } from '@tileloom/widgets';
import { bar } from '@tileloom/widgets/bar';
import { line } from '@tileloom/widgets/line';
import '@tileloom/react/styles.css';
import { starter } from './dashboard';
import { orderCount, orderList, ordersPerDay } from './orders';

export default function App() {
  const [saved, setSaved] = useState(starter);

  return (
    <Dashboard
      dashboard={saved}
      widgetTypes={[kpi, line, bar, table]}
      dataSources={[orderCount, ordersPerDay, orderList]}
      canEdit
      onSave={setSaved}
    />
  );
}
