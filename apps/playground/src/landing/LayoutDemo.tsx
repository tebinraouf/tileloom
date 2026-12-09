import { useState } from 'react';
import {
  addToLayout,
  BREAKPOINTS,
  GRID_COLUMNS,
  layoutForBreakpoint,
  removeFromLayout,
  type Breakpoint,
  type DashboardLayout,
} from '@tileloom/react';
import { Plus, RotateCcw, X } from 'lucide-react';

const START: DashboardLayout = {
  lg: [
    { i: 'Revenue', x: 0, y: 0, w: 3, h: 2 },
    { i: 'Orders', x: 3, y: 0, w: 3, h: 2 },
    { i: 'Trend', x: 6, y: 0, w: 6, h: 4 },
    { i: 'Top products', x: 0, y: 2, w: 6, h: 4 },
    { i: 'Map', x: 6, y: 4, w: 3, h: 2 },
    { i: 'Notes', x: 9, y: 4, w: 3, h: 2 },
  ],
};

const COLORS = [
  'bg-amber-300 text-amber-950',
  'bg-sky-300 text-sky-950',
  'bg-emerald-300 text-emerald-950',
  'bg-rose-300 text-rose-950',
  'bg-violet-300 text-violet-950',
  'bg-lime-300 text-lime-950',
  'bg-orange-300 text-orange-950',
  'bg-cyan-300 text-cyan-950',
];

/** Preview widths, as a share of the full stage, so smaller breakpoints look narrower. */
const STAGE_WIDTH: Record<Breakpoint, string> = {
  lg: '100%',
  md: '84%',
  sm: '58%',
  xs: '40%',
  xxs: '26%',
};

const ROW = 34;

export function LayoutDemo() {
  const [layout, setLayout] = useState(START);
  const [breakpoint, setBreakpoint] = useState<Breakpoint>('lg');
  const [count, setCount] = useState(0);
  const cols = GRID_COLUMNS[breakpoint];
  const items = layoutForBreakpoint(layout, breakpoint);
  const rows = Math.max(...items.map((item) => item.y + item.h), 1);
  const order = layout.lg.map((item) => item.i);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Screen size" className="flex flex-wrap gap-1">
          {BREAKPOINTS.map((bp) => (
            <button
              key={bp}
              type="button"
              aria-pressed={breakpoint === bp}
              onClick={() => setBreakpoint(bp)}
              className="rounded-full border border-stone-300 px-3 py-1.5 font-mono text-xs aria-pressed:border-stone-900 aria-pressed:bg-stone-900 aria-pressed:text-white dark:border-stone-700 dark:aria-pressed:border-amber-300 dark:aria-pressed:bg-amber-300 dark:aria-pressed:text-stone-900"
            >
              {bp} · {GRID_COLUMNS[bp]} cols
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => {
            const next = count + 1;
            setCount(next);
            setLayout((current) => addToLayout(current, `New ${next}`, { w: 3, h: 2 }));
          }}
          className="flex items-center gap-1 rounded-full bg-stone-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-amber-300 dark:text-stone-900"
        >
          <Plus size={14} aria-hidden /> Add tile
        </button>
        <button
          type="button"
          onClick={() => {
            setLayout(START);
            setCount(0);
          }}
          className="flex items-center gap-1 rounded-full border border-stone-300 px-3 py-1.5 text-xs dark:border-stone-700"
        >
          <RotateCcw size={14} aria-hidden /> Reset
        </button>
      </div>

      <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-100 p-3 dark:border-stone-700 dark:bg-stone-900/60">
        <div
          className="relative mx-auto transition-[width] duration-500 ease-out"
          style={{ width: STAGE_WIDTH[breakpoint], minWidth: 150, height: rows * ROW }}
        >
          {items.map((item) => {
            const color = COLORS[order.indexOf(item.i) % COLORS.length];
            return (
              <div
                key={item.i}
                className={`group absolute p-1 transition-all duration-500 ease-out motion-reduce:transition-none`}
                style={{
                  left: `${(item.x / cols) * 100}%`,
                  width: `${(item.w / cols) * 100}%`,
                  top: item.y * ROW,
                  height: item.h * ROW,
                }}
              >
                <div
                  className={`flex h-full items-start justify-between gap-1 overflow-hidden rounded-xl p-2 text-xs font-semibold ${color}`}
                >
                  <span className="truncate">{item.i}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.i}`}
                    onClick={() => setLayout((current) => removeFromLayout(current, item.i))}
                    className="rounded opacity-60 hover:opacity-100 focus-visible:opacity-100"
                  >
                    <X size={14} aria-hidden />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-3 text-sm text-stone-600 dark:text-stone-400">
        You only lay out the 12-column <code className="font-mono">lg</code> grid.{' '}
        <code className="font-mono">layoutForBreakpoint</code> works out the smaller ones, keeping
        reading order and never overlapping tiles. New tiles go into the first free spot.
      </p>
    </div>
  );
}
