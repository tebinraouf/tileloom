/**
 * Chart colors from the host page. ECharts needs concrete colors, so the CSS tokens are read
 * from the chart's own element (where the dashboard's theme variables apply) and turned into
 * plain rgb() values: ECharts can't do its color math on oklch() or color-mix().
 */
export interface ChartTheme {
  text: string;
  muted: string;
  border: string;
  /** Tooltip surface and its text. */
  popover: string;
  popoverText: string;
  fontFamily: string;
  /** Series colors, in order. */
  palette: string[];
  /** The page reads right to left around the chart: the legend goes to the top right. */
  rtl?: boolean;
}

/**
 * Used for series 2 to 5 when the page sets no chart tokens. Series 1 is the text color, so a
 * single-series chart matches the page exactly. These hues stay distinct on light and dark
 * backgrounds and for the common kinds of color blindness (Okabe and Ito's palette).
 */
export const FALLBACK_PALETTE = ['#0072b2', '#e69f00', '#009e73', '#cc79a7'];

const token = (name: string, fallback: string) =>
  `var(--tl-${name}, var(--tl-preset-${name}, ${fallback}))`;

let canvas: CanvasRenderingContext2D | null | undefined;

/** Converts any CSS color the browser understands to rgb()/rgba(), by drawing one pixel. */
function toRgb(color: string): string {
  canvas ??= (() => {
    try {
      return document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    } catch {
      return null;
    }
  })();
  if (!canvas || !color) return color;
  canvas.clearRect(0, 0, 1, 1);
  canvas.fillStyle = '#000';
  canvas.fillStyle = color;
  canvas.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
  return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${(a! / 255).toFixed(3)})`;
}

/** Resolves a CSS color expression in the context of `element`. */
function resolve(element: HTMLElement, expression: string): string {
  const probe = document.createElement('span');
  probe.style.display = 'none';
  probe.style.color = expression;
  element.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return toRgb(color);
}

export function readChartTheme(element: HTMLElement): ChartTheme {
  const text = resolve(element, 'currentColor');
  return {
    text,
    muted: resolve(
      element,
      token('muted-foreground', 'color-mix(in oklab, currentColor 78%, transparent)'),
    ),
    border: resolve(element, token('border', 'color-mix(in oklab, currentColor 15%, transparent)')),
    popover: resolve(element, token('popover', 'Canvas')),
    popoverText: resolve(element, token('popover-foreground', 'CanvasText')),
    fontFamily: getComputedStyle(element).fontFamily,
    palette: [
      resolve(element, token('chart-1', 'currentColor')),
      ...FALLBACK_PALETTE.map((fallback, index) =>
        resolve(element, token(`chart-${index + 2}`, fallback)),
      ),
    ],
    // The chart's own element is always left to right, so ask the one around it.
    rtl: getComputedStyle(element.parentElement ?? element).direction === 'rtl',
  };
}
