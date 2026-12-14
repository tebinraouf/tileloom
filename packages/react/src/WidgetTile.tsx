import { Suspense, useId, useMemo, type KeyboardEvent, type ReactNode } from 'react';
import * as z4 from 'zod/v4/core';
import {
  isEmptyResult,
  type JsonValue,
  type ShapedResult,
  type WidgetInstance,
} from '@tileloom/core';
import {
  AlertTriangle,
  GripVertical,
  Inbox,
  Link2,
  Loader2,
  Pencil,
  Puzzle,
  RefreshCw,
  X,
} from 'lucide-react';
import { useDashboardContext } from './dashboard-context';
import type { NudgeKey } from './keyboard-layout';
import type { Labels } from './labels';
import { Message } from './Message';
import { buttonBase, buttonClass, cn } from './lib/utils';
import { UnknownDataSourceError, useWidgetData, type QueryFailure } from './use-widget-data';
import type { ReactWidgetType } from './widget-type';

function TileFrame({
  title,
  actions,
  children,
}: {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <article
      aria-labelledby={title ? headingId : undefined}
      className="tl:flex tl:h-full tl:flex-col tl:overflow-hidden tl:rounded-[var(--tl-radius,0.75rem)] tl:border tl:border-border tl:bg-card tl:text-card-foreground"
    >
      {(title || actions) && (
        <header className="tl:flex tl:min-h-10 tl:items-center tl:gap-2 tl:pt-2 tl:pr-2 tl:pl-4">
          <h3
            id={headingId}
            className="tl:min-w-0 tl:flex-1 tl:truncate tl:text-sm tl:font-semibold"
          >
            {title}
          </h3>
          {actions}
        </header>
      )}
      <div className="tl:min-h-0 tl:flex-1 tl:overflow-auto tl:px-4 tl:pt-2 tl:pb-4">
        {children}
      </div>
    </article>
  );
}

interface EditProps {
  /**
   * True once react-grid-layout's grid has arrived (decision 197). The tile controls show only
   * then, in edit mode, and the refresh button never shows in edit mode.
   */
  gridReady?: boolean;
  onRemove?: () => void;
  /** Opens the wizard for this widget. Not offered for a type that isn't registered. */
  onEdit?: () => void;
  /** Moves or resizes the tile by grid cells, from the keyboard. */
  onNudge?: (key: NudgeKey) => void;
  /** Id of the element that explains the keyboard controls. */
  keyboardHintId?: string;
}

/** Drag handle, edit and remove buttons shown in each tile's header while editing. */
function EditControls({
  title,
  onEdit,
  onRemove,
  onNudge,
  keyboardHintId,
}: { title: string } & Omit<EditProps, 'gridReady'>) {
  const { labels } = useDashboardContext();
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    // Which arrow it is, and what it does, is worked out with the wizard's code (decision 14).
    if (
      !event.key.startsWith('Arrow') ||
      !onNudge ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    event.preventDefault();
    onNudge([event.key, event.shiftKey]);
  };
  return (
    <>
      <button
        type="button"
        onKeyDown={onKeyDown}
        aria-describedby={keyboardHintId}
        aria-label={labels.moveWidget(title)}
        title={labels.moveWidget(title)}
        className={cn(
          buttonClass,
          'tl-drag-handle tl:size-8 tl:cursor-grab tl:text-muted-foreground',
        )}
      >
        <GripVertical aria-hidden size={14} />
      </button>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          aria-label={labels.editWidget(title)}
          title={labels.editWidget(title)}
          className={cn(buttonClass, 'tl:size-8 tl:text-muted-foreground')}
        >
          <Pencil aria-hidden size={14} />
        </button>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={labels.removeWidget(title)}
        title={labels.removeWidget(title)}
        className={cn(
          buttonBase,
          'tl:hover:bg-accent tl:size-8 tl:text-muted-foreground tl:hover:text-destructive',
        )}
      >
        <X aria-hidden size={14} />
      </button>
    </>
  );
}

function failureMessage(failure: QueryFailure, labels: Labels): string {
  if (failure.error instanceof UnknownDataSourceError) {
    return labels.unknownDataSource(failure.error.dataSourceId);
  }
  return failure.error instanceof Error ? failure.error.message : String(failure.error);
}

/** True when the widget has results and every one of them is empty. */
function isAllEmpty(data: Record<string, ShapedResult[]>): boolean {
  const results = Object.values(data).flat();
  return results.length > 0 && results.every(isEmptyResult);
}

function KnownWidget({
  widget,
  type,
  ...editProps
}: { widget: WidgetInstance; type: ReactWidgetType } & EditProps) {
  const { labels, live, editing } = useDashboardContext();
  const state = useWidgetData(widget);
  // Memoized so widgets get the same options object until the options change, which keeps
  // their own memos (a chart's option, say) from rebuilding on every render.
  const parsed = useMemo(() => {
    const options = widget.options ?? ({} as Record<string, JsonValue>);
    return type.optionsSchema
      ? z4.safeParse(type.optionsSchema, options)
      : { success: true as const, data: options };
  }, [type.optionsSchema, widget.options]);

  const refreshing = state.status === 'success' && state.isRefreshing;
  // A widget without queries, such as a form, has nothing to refresh. Neither has a tile drawn
  // before the measurement: the grid remounts it, and a focused button would lose its focus.
  const canRefresh =
    live &&
    parsed.success &&
    widget.queries.length > 0 &&
    (state.status === 'success' || state.status === 'error');
  const title = widget.title ?? type.name;
  const refreshButton = editing ? (
    editProps.gridReady && <EditControls title={title} {...editProps} />
  ) : canRefresh ? (
    <button
      type="button"
      onClick={state.refetch}
      disabled={refreshing}
      aria-label={labels.refresh}
      title={labels.refresh}
      className={cn(buttonClass, 'tl:size-8 tl:text-muted-foreground')}
    >
      <RefreshCw aria-hidden size={14} className={cn(refreshing && 'tl:animate-spin')} />
    </button>
  ) : null;

  const loading = (
    <Message icon={<Loader2 aria-hidden size={18} className="tl:animate-spin" />}>
      {labels.loading}
    </Message>
  );
  let body: ReactNode;
  if (!parsed.success) {
    body = (
      <Message tone="error" icon={<AlertTriangle aria-hidden size={18} />}>
        {labels.invalidOptions}
      </Message>
    );
  } else if (state.status === 'loading') {
    body = loading;
  } else if (state.status === 'waiting') {
    body = (
      <Message icon={<Link2 aria-hidden size={18} />}>
        {labels.waitingForContext(state.missing)}
      </Message>
    );
  } else if (state.status === 'error') {
    body = (
      <Message
        tone="error"
        icon={<AlertTriangle aria-hidden size={18} />}
        action={
          <button
            type="button"
            onClick={state.refetch}
            className={cn(buttonClass, 'tl:border tl:border-border tl:px-3 tl:py-1')}
          >
            {labels.retry}
          </button>
        }
      >
        <span className="tl:font-medium tl:text-foreground">{labels.queryFailed}</span>
        {state.failures.map((failure) => (
          <span key={`${failure.slot}:${failure.dataSourceId}`} className="tl:text-xs">
            {failureMessage(failure, labels)}
          </span>
        ))}
      </Message>
    );
  } else if (isAllEmpty(state.data)) {
    body = <Message icon={<Inbox aria-hidden size={18} />}>{labels.empty}</Message>;
  } else {
    const Component = type.component;
    // The fallback shows while a lazy component, such as the form tile, downloads.
    body = (
      <Suspense fallback={loading}>
        <Component
          widget={widget}
          options={parsed.data}
          data={state.data}
          isRefreshing={state.isRefreshing}
        />
      </Suspense>
    );
  }
  return (
    <TileFrame title={title} actions={refreshButton}>
      <div aria-busy={state.status === 'loading' || refreshing} className="tl:h-full">
        {body}
      </div>
    </TileFrame>
  );
}

/** One tile: the widget's component with its data, or a placeholder when its type is unknown. */
export function WidgetTile({ widget, ...editProps }: { widget: WidgetInstance } & EditProps) {
  const { widgetTypes, labels, editing } = useDashboardContext();
  const type = widgetTypes.get(widget.type);
  if (!type) {
    return (
      <TileFrame
        title={widget.title}
        actions={
          editing && editProps.gridReady ? (
            <EditControls title={widget.title ?? widget.type} {...editProps} onEdit={undefined} />
          ) : null
        }
      >
        <Message icon={<Puzzle aria-hidden size={18} />}>
          {labels.unknownWidgetType(widget.type)}
        </Message>
      </TileFrame>
    );
  }
  return <KnownWidget widget={widget} type={type} {...editProps} />;
}
