import { useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Responsive, useContainerWidth } from 'react-grid-layout';
import {
  addToLayout,
  BREAKPOINTS,
  createDataSourceRegistry,
  createWidgetTypeRegistry,
  GRID_COLUMNS,
  layoutForBreakpoint,
  loadDashboard,
  type AnyDataSource,
  type Dashboard as DashboardJson,
  type DashboardLayout,
} from '@tileloom/core';
import { AlertTriangle } from 'lucide-react';
import { DashboardContext, type DashboardContextValue } from './dashboard-context';
import { defaultLabels, type Labels } from './labels';
import { cn } from './lib/utils';
import type { ReactWidgetType } from './widget-type';
import { WidgetTile } from './WidgetTile';

/** react-grid-layout's default breakpoint widths, in pixels. */
const BREAKPOINT_WIDTHS = { lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 };
const STATIC = { enabled: false } as const;

export interface DashboardProps {
  /** The saved dashboard JSON. Older versions are migrated before rendering. */
  dashboard: DashboardJson;
  // `any` lets widget types with different options schemas share one array.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  widgetTypes: readonly ReactWidgetType<any>[];
  dataSources: readonly AnyDataSource[];
  /** Values that widget params can bind to with `{ "$ctx": "key" }`. */
  context?: Readonly<Record<string, unknown>>;
  /** Share a TanStack Query cache with your app. Without it the dashboard creates its own. */
  queryClient?: QueryClient;
  /** Override any user-facing string. */
  labels?: Partial<Labels>;
  /** Height of one grid row in pixels. */
  rowHeight?: number;
  className?: string;
}

const EMPTY_CONTEXT = Object.freeze({});

export function Dashboard({
  dashboard,
  widgetTypes,
  dataSources,
  context = EMPTY_CONTEXT,
  queryClient,
  labels,
  rowHeight = 48,
  className,
}: DashboardProps) {
  const [ownClient] = useState(() => queryClient ?? new QueryClient());
  const { width, containerRef, mounted } = useContainerWidth();

  const types = useMemo(() => createWidgetTypeRegistry(widgetTypes), [widgetTypes]);
  const sources = useMemo(() => createDataSourceRegistry(dataSources), [dataSources]);
  const allLabels = useMemo(() => ({ ...defaultLabels, ...labels }), [labels]);
  const loaded = useMemo(
    () => loadDashboard(dashboard, { widgetTypes: types, dataSources: sources }),
    [dashboard, types, sources],
  );

  const value = useMemo<DashboardContextValue>(
    () => ({ widgetTypes: types, dataSources: sources, context, labels: allLabels }),
    [types, sources, context, allLabels],
  );

  const layouts = useMemo(() => {
    if (!loaded.ok) return {};
    // A widget missing from `lg` still gets a spot, at its type's default size.
    let layout: DashboardLayout = loaded.dashboard.layout;
    for (const widget of loaded.dashboard.widgets) {
      if (!layout.lg.some((item) => item.i === widget.id)) {
        layout = addToLayout(layout, widget.id, types.get(widget.type)?.defaultSize);
      }
    }
    return Object.fromEntries(BREAKPOINTS.map((bp) => [bp, layoutForBreakpoint(layout, bp)]));
  }, [loaded, types]);

  let content;
  if (!loaded.ok) {
    content = (
      <div
        role="alert"
        className="tl:flex tl:items-start tl:gap-2 tl:rounded-[var(--tl-radius,0.75rem)] tl:border tl:border-destructive tl:p-4 tl:text-sm"
      >
        <AlertTriangle aria-hidden size={18} className="tl:shrink-0 tl:text-destructive" />
        <div>
          <p className="tl:font-semibold">{allLabels.invalidDashboard}</p>
          <ul className="tl:mt-1 tl:text-muted-foreground">
            {loaded.errors.map((issue) => (
              <li key={`${issue.path}:${issue.message}`}>
                <code>{issue.path}</code>: {issue.message}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  } else if (loaded.dashboard.widgets.length === 0) {
    content = (
      <p className="tl:p-8 tl:text-center tl:text-sm tl:text-muted-foreground">
        {allLabels.emptyDashboard}
      </p>
    );
  } else if (mounted) {
    content = (
      <Responsive
        width={width}
        layouts={layouts}
        breakpoints={BREAKPOINT_WIDTHS}
        cols={GRID_COLUMNS}
        rowHeight={rowHeight}
        margin={[12, 12]}
        containerPadding={[0, 0]}
        dragConfig={STATIC}
        resizeConfig={STATIC}
      >
        {loaded.dashboard.widgets.map((widget) => (
          <div key={widget.id}>
            <WidgetTile widget={widget} />
          </div>
        ))}
      </Responsive>
    );
  }

  return (
    <QueryClientProvider client={queryClient ?? ownClient}>
      <DashboardContext.Provider value={value}>
        <section
          ref={containerRef}
          aria-label={loaded.ok ? loaded.dashboard.title : undefined}
          className={cn('tl-root tl:relative tl:w-full', className)}
        >
          {content}
        </section>
      </DashboardContext.Provider>
    </QueryClientProvider>
  );
}
