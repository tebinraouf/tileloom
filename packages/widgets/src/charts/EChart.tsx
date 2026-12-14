import { useEffect, useRef, useState } from 'react';
import type { EChartsCoreOption, EChartsType } from 'echarts/core';
import { AlertTriangle } from 'lucide-react';
import { readChartTheme, type ChartTheme } from './theme';

type Init = (node: HTMLElement) => EChartsType;

/** Downloads a chart type's drawing code. Called once per chart type and page (decision 196). */
export type LoadECharts = () => Promise<{ init: Init }>;

interface EChartProps {
  /** Builds the ECharts option from colors read off the page. */
  option: (theme: ChartTheme) => EChartsCoreOption;
  load: LoadECharts;
  /** Shown in place of the chart when its drawing code couldn't be downloaded. */
  failed: string;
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
 * Hosts one ECharts instance, once the chart type's drawing code has arrived through import():
 * SVG renderer (crisp at any zoom, and text is real text), resized
 * with its tile and disposed on unmount. The chart is hidden from screen readers; widgets
 * render the same numbers as a table for them. It is always drawn left to right: the SVG
 * renderer's text anchors follow the page's direction, which in a right-to-left page puts axis
 * labels over the plot.
 */
export function EChart({ option, load, failed }: EChartProps) {
  const element = useRef<HTMLDivElement>(null);
  const chart = useRef<EChartsType | null>(null);
  const themeVersion = useThemeVersion();
  // Requested in an effect, so a server and the first render in the browser draw the same thing
  // (decision 100). Undefined until the code arrives, false if it couldn't.
  const [engine, setEngine] = useState<{ init: Init } | false>();

  // React ignores state set after unmount, and the effect below then never runs.
  useEffect(() => {
    load().then(setEngine, () => setEngine(false));
  }, [load]);

  useEffect(() => {
    if (!engine) return;
    const node = element.current!;
    const instance = engine.init(node);
    chart.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(node);
    return () => {
      observer.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, [engine]);

  // Runs right after the effect above when the code arrives, so the chart draws at once. While
  // there is no chart, `?.` skips the whole call, the theme read included.
  useEffect(() => {
    chart.current?.setOption(option(readChartTheme(element.current!)), { notMerge: true });
  }, [option, themeVersion, engine]);

  // The plot area stays blank while the code downloads, as in a server's HTML (no spinner,
  // decision 196). The message sits outside dir="ltr", so it keeps the page's direction.
  return engine === false ? (
    <div
      role="status"
      className="tl:flex tl:h-full tl:min-h-24 tl:flex-col tl:items-center tl:justify-center tl:gap-2 tl:p-2 tl:text-center tl:text-sm tl:text-muted-foreground"
    >
      <AlertTriangle aria-hidden size={18} className="tl:text-destructive" />
      <p className="tl:m-0">{failed}</p>
    </div>
  ) : (
    <div ref={element} aria-hidden dir="ltr" className="tl:h-full tl:min-h-24 tl:w-full" />
  );
}
