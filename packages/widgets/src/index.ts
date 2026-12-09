// Widgets without heavy dependencies are exported here. Chart widgets get their own entry
// points (`@tileloom/widgets/line`), so ECharts only loads for apps that use them.
export { createKpiWidget, defaultKpiLabels, kpi, kpiOptionsSchema } from './kpi';
export type { KpiLabels, KpiOptions, KpiWidgetConfig } from './kpi';
export { changeFrom, formatRatio, formatValue } from './format';
export type { Change, FormatOptions, NumberFormat } from './format';
