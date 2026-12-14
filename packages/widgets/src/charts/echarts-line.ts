import { init as initECharts, use as registerECharts } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';

// Downloaded with import() when the first line chart draws (decision 196). The parts are
// registered inside `init`, not at the top: the package has `"sideEffects": false`, so a bundler
// may drop a top-level call whose result nothing uses, and the chart would draw nothing.
export const init = (node: HTMLElement) => {
  registerECharts([LineChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);
  return initECharts(node, null, { renderer: 'svg' });
};
