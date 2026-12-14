// Widgets without heavy dependencies are exported here. Chart widgets get their own entry
// points (`@tileloom/widgets/line`), and download ECharts with import() when the first chart of
// their type draws (decision 196).
export { createKpiWidget, defaultKpiLabels, kpi, kpiOptionsSchema } from './kpi';
export type { KpiLabels, KpiOptions, KpiWidgetConfig } from './kpi';
export { createTableWidget, defaultTableLabels, table, tableOptionsSchema } from './table';
export type { TableLabels, TableOptions, TableWidgetConfig } from './table';
export { createListWidget, defaultListLabels, list, listOptionsSchema } from './list';
export type { ListLabels, ListOptions, ListWidgetConfig } from './list';
export { changeFrom, formatRatio, formatValue } from './format';
export type { Change, FormatOptions, NumberFormat } from './format';
