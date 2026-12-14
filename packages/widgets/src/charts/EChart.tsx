import { useEffect, useRef, useState } from 'react';
import { init, type EChartsCoreOption, type EChartsType } from 'echarts/core';
import { readChartTheme, type ChartTheme } from './theme';

interface EChartProps {
  /** Builds the ECharts option from colors read off the page. */
  option: (theme: ChartTheme) => EChartsCoreOption;
}

/**
 * Re-reads colors when the host switches dark mode, and the legend's side when it switches
 * direction, on <html> or <body>. A `dir` change on a wrapper closer to the chart is picked up
 * the next time the option is rebuilt.
 */
function useThemeVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() => setVersion((current) => current + 1));
    for (const target of [document.documentElement, document.body]) {
      observer.observe(target, {
        attributes: true,
        attributeFilter: ['class', 'data-theme', 'style', 'dir'],
      });
    }
    return () => observer.disconnect();
  }, []);
  return version;
}

/**
 * Hosts one ECharts instance: SVG renderer (crisp at any zoom, and text is real text), resized
 * with its tile and disposed on unmount. The chart is hidden from screen readers; widgets
 * render the same numbers as a table for them. It is always drawn left to right: the SVG
 * renderer's text anchors follow the page's direction, which in a right-to-left page puts axis
 * labels over the plot.
 */
export function EChart({ option }: EChartProps) {
  const element = useRef<HTMLDivElement>(null);
  const chart = useRef<EChartsType | null>(null);
  const themeVersion = useThemeVersion();

  useEffect(() => {
    const node = element.current!;
    const instance = init(node, null, { renderer: 'svg' });
    chart.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(node);
    return () => {
      observer.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    const node = element.current!;
    chart.current?.setOption(option(readChartTheme(node)), { notMerge: true });
  }, [option, themeVersion]);

  return <div ref={element} aria-hidden dir="ltr" className="tl:h-full tl:min-h-24 tl:w-full" />;
}
