import { init as initECharts, use as registerECharts } from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';

// Downloaded with import() when the first bar chart draws. Registered inside `init` for the
// reason given in echarts-line.ts (decision 196).
export const init = (node: HTMLElement) => {
  registerECharts([BarChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);
  return initECharts(node, null, { renderer: 'svg' });
};
