import { useEffect, useState, type ReactNode } from 'react';
import {
  bind,
  executeQuery,
  MissingContextError,
  resolveParams,
  type AnyDataSource,
  type Params,
  type ShapedResult,
} from '@tileloom/react';
import { Link2, Loader2 } from 'lucide-react';
import { DataTable, LineChart, StatTile } from './charts';
import { orders, revenue, STORES, topProducts } from './demo-sources';

interface DemoTile {
  id: string;
  title: string;
  source: AnyDataSource;
  params: Params;
  className: string;
}

const TILES: DemoTile[] = [
  {
    id: 'kpi',
    title: 'Revenue',
    source: revenue,
    params: { storeId: bind('storeId'), days: bind('days', 30) },
    className: 'sm:col-span-1',
  },
  {
    id: 'trend',
    title: 'Daily orders',
    source: orders,
    params: { storeId: bind('storeId'), days: bind('days', 30) },
    className: 'sm:col-span-2',
  },
  {
    id: 'top',
    title: 'Top products',
    source: topProducts,
    params: { storeId: bind('storeId') },
    className: 'sm:col-span-3',
  },
];

type TileState =
  | { status: 'loading' }
  | { status: 'ready'; result: ShapedResult }
  | { status: 'waiting'; missing: string[] }
  | { status: 'error'; message: string };

function useTile(tile: DemoTile, context: Record<string, unknown>): TileState {
  const key = JSON.stringify(context);
  // Each settled result remembers which context it was fetched for; a stale one reads as loading.
  const [settled, setSettled] = useState<{ key: string; state: TileState } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    executeQuery({
      source: tile.source,
      params: tile.params,
      context: JSON.parse(key) as Record<string, unknown>,
      signal: controller.signal,
      validate: import.meta.env.DEV,
    }).then(
      (result) => setSettled({ key, state: { status: 'ready', result } }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const state: TileState =
          error instanceof MissingContextError
            ? { status: 'waiting', missing: error.missing }
            : { status: 'error', message: String(error) };
        setSettled({ key, state });
      },
    );
    return () => controller.abort();
  }, [tile, key]);
  return settled?.key === key ? settled.state : { status: 'loading' };
}

function Tile({ tile, context }: { tile: DemoTile; context: Record<string, unknown> }) {
  const state = useTile(tile, context);
  let body: ReactNode;
  if (state.status === 'loading') {
    body = (
      <div className="flex h-full items-center justify-center text-stone-400">
        <Loader2 className="animate-spin" size={20} aria-label="Loading" />
      </div>
    );
  } else if (state.status === 'waiting') {
    body = (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-stone-500 dark:text-stone-400">
        <Link2 size={20} aria-hidden />
        Waiting for context: <code className="font-mono">{state.missing.join(', ')}</code>
      </div>
    );
  } else if (state.status === 'error') {
    body = <p className="text-sm text-red-700 dark:text-red-400">{state.message}</p>;
  } else {
    const { result } = state;
    body =
      result.shape === 'scalar' ? (
        <StatTile data={result.data} />
      ) : result.shape === 'series' ? (
        <LineChart data={result.data} />
      ) : (
        <DataTable data={result.data} />
      );
  }
  return (
    <section
      aria-label={tile.title}
      aria-busy={state.status === 'loading'}
      className={`flex min-h-48 flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-sm dark:border-stone-800 dark:bg-stone-900 ${tile.className}`}
    >
      <h3 className="mb-3 text-sm font-semibold">{tile.title}</h3>
      <div className="flex-1">{body}</div>
    </section>
  );
}

export function LiveDemo() {
  const [storeId, setStoreId] = useState<string>(STORES[0].id);
  const [days, setDays] = useState(30);
  const context: Record<string, unknown> = storeId ? { storeId, days } : { days };
  const sample = TILES[1]!;
  const resolved = resolveParams(sample.params, context);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div>
        <div className="mb-4 flex flex-wrap items-end gap-4 rounded-2xl bg-amber-100/70 p-4 dark:bg-amber-950/40">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Store (your app's state)
            <select
              value={storeId}
              onChange={(event) => setStoreId(event.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-900"
            >
              {STORES.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
              <option value="">None selected</option>
            </select>
          </label>
          <fieldset className="flex flex-col gap-1 text-sm font-medium">
            <legend className="mb-1">Range</legend>
            <div className="flex gap-1">
              {[7, 30, 90].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={days === value}
                  onClick={() => setDays(value)}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-2 aria-pressed:border-stone-900 aria-pressed:bg-stone-900 aria-pressed:text-white dark:border-stone-700 dark:bg-stone-900 dark:aria-pressed:border-amber-300 dark:aria-pressed:bg-amber-300 dark:aria-pressed:text-stone-900"
                >
                  {value}d
                </button>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Sample data, generated in your browser.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {TILES.map((tile) => (
            <Tile key={tile.id} tile={tile} context={context} />
          ))}
        </div>
      </div>
      <aside className="flex flex-col gap-3 text-sm">
        <div>
          <p className="mb-1 font-medium">Saved in the dashboard JSON</p>
          <pre className="overflow-x-auto rounded-xl bg-stone-900 p-3 font-mono text-xs leading-relaxed text-stone-100">
            {JSON.stringify({ dataSourceId: sample.source.id, params: sample.params }, null, 2)}
          </pre>
        </div>
        <div>
          <p className="mb-1 font-medium">What the data source receives</p>
          <pre
            aria-live="polite"
            className="overflow-x-auto rounded-xl bg-stone-900 p-3 font-mono text-xs leading-relaxed text-emerald-300"
          >
            {resolved.ok
              ? JSON.stringify(resolved.params, null, 2)
              : `// not called yet\n// missing: ${resolved.missing.join(', ')}`}
          </pre>
        </div>
        <p className="text-stone-600 dark:text-stone-400">
          The widget stores a reference to <code className="font-mono">storeId</code>, not the
          value. Change the store and every bound tile re-runs. Pick “None selected” to see what a
          tile shows when its context is missing.
        </p>
      </aside>
    </div>
  );
}
