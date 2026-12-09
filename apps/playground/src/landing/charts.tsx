import { useId, useState } from 'react';
import type { ScalarResult, SeriesResult, TableResult } from '@tileloom/react';
import { TrendingDown, TrendingUp } from 'lucide-react';

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('en-US');
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** KPI tile: label, compact value, and the change against `previous`. */
export function StatTile({ data }: { data: ScalarResult }) {
  const value = typeof data.value === 'number' ? data.value : null;
  const change =
    value !== null && data.previous ? (value - data.previous) / Math.abs(data.previous) : null;
  const up = change !== null && change >= 0;
  return (
    <div className="flex h-full flex-col justify-between">
      <p className="text-sm text-stone-500 dark:text-stone-400">{data.label}</p>
      <p className="text-4xl font-semibold tracking-tight">
        {value === null ? '–' : `${data.unit === 'USD' ? '$' : ''}${compact.format(value)}`}
      </p>
      {change !== null && (
        <p className="text-sm">
          <span
            className={`inline-flex items-center gap-1 font-medium ${
              up ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
            }`}
          >
            {up ? <TrendingUp size={16} aria-hidden /> : <TrendingDown size={16} aria-hidden />}
            {up ? '+' : '−'}
            {Math.abs(change * 100).toFixed(1)}%
          </span>
          <span className="block text-stone-500 dark:text-stone-400">vs previous period</span>
        </p>
      )}
    </div>
  );
}

/** Single-series line chart with a crosshair tooltip. One series, so no legend. */
export function LineChart({ data }: { data: SeriesResult }) {
  const [hover, setHover] = useState<number | null>(null);
  const titleId = useId();
  const series = data.series[0];
  if (!series || series.points.length === 0) {
    return <p className="text-sm text-stone-500">No data</p>;
  }
  const points = series.points;
  const ys = points.map(([, y]) => y ?? 0);
  const max = Math.ceil(Math.max(...ys) / 50) * 50;
  const W = 320;
  const H = 120;
  const PAD = { l: 28, r: 6, t: 8, b: 18 };
  const x = (i: number) => PAD.l + (i / (points.length - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  const path = points.map(([, v], i) => `${i ? 'L' : 'M'}${x(i)},${y(v ?? 0)}`).join('');
  const active = hover === null ? null : points[hover];

  return (
    <figure className="relative h-full">
      <figcaption id={titleId} className="sr-only">
        {series.label} per day, {points.length} days
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-full w-full overflow-visible"
        role="img"
        aria-labelledby={titleId}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const px = ((event.clientX - box.left) / box.width) * W;
          const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (points.length - 1));
          setHover(Math.min(points.length - 1, Math.max(0, i)));
        }}
      >
        {[0, max / 2, max].map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(tick)}
              y2={y(tick)}
              className="stroke-stone-200 dark:stroke-stone-700"
              strokeWidth={1}
            />
            <text
              x={PAD.l - 6}
              y={y(tick) + 3}
              textAnchor="end"
              className="fill-stone-500 text-[9px] tabular-nums dark:fill-stone-400"
            >
              {compact.format(tick)}
            </text>
          </g>
        ))}
        <path
          d={path}
          fill="none"
          className="stroke-[#257de0] dark:stroke-[#338ced]"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {active && hover !== null && (
          <g>
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.t}
              y2={H - PAD.b}
              className="stroke-stone-400 dark:stroke-stone-500"
              strokeWidth={1}
            />
            <circle
              cx={x(hover)}
              cy={y(active[1] ?? 0)}
              r={4}
              className="fill-[#257de0] stroke-white dark:fill-[#338ced] dark:stroke-stone-900"
              strokeWidth={2}
            />
          </g>
        )}
        <text x={PAD.l} y={H - 4} className="fill-stone-500 text-[9px] dark:fill-stone-400">
          {day.format(new Date(points[0]![0]))}
        </text>
        <text
          x={W - PAD.r}
          y={H - 4}
          textAnchor="end"
          className="fill-stone-500 text-[9px] dark:fill-stone-400"
        >
          {day.format(new Date(points.at(-1)![0]))}
        </text>
      </svg>
      {active && hover !== null && (
        <div
          className="pointer-events-none absolute top-0 rounded-md bg-stone-900 px-2 py-1 text-xs text-white shadow dark:bg-stone-100 dark:text-stone-900"
          style={{
            left: `${(x(hover) / W) * 100}%`,
            transform: `translateX(${hover > points.length / 2 ? '-105%' : '5%'})`,
          }}
        >
          <span className="block opacity-70">{day.format(new Date(active[0]))}</span>
          <strong>{whole.format(active[1] ?? 0)}</strong> orders
        </div>
      )}
      <table className="sr-only">
        <thead>
          <tr>
            <th>Day</th>
            <th>{series.label}</th>
          </tr>
        </thead>
        <tbody>
          {points.map(([d, v]) => (
            <tr key={String(d)}>
              <td>{day.format(new Date(d))}</td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export function DataTable({ data }: { data: TableResult }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-stone-200 text-left text-stone-500 dark:border-stone-700 dark:text-stone-400">
          {data.columns.map((column) => (
            <th
              key={column.key}
              scope="col"
              className={`pb-1.5 font-medium ${column.type === 'number' ? 'text-right' : ''}`}
            >
              {column.label ?? column.key}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.rows.map((row, index) => (
          <tr key={index} className="border-b border-stone-100 last:border-0 dark:border-stone-800">
            {data.columns.map((column) => {
              const cell = row[column.key];
              return (
                <td
                  key={column.key}
                  className={`py-1.5 ${column.type === 'number' ? 'text-right tabular-nums' : ''}`}
                >
                  {typeof cell === 'number' ? whole.format(cell) : String(cell ?? '')}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
