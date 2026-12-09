import { useId, useMemo, type KeyboardEvent, type ReactNode } from 'react';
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
import type { Nudge } from './keyboard-layout';
import type { Labels } from './labels';
import { buttonClass, cn } from './lib/utils';
import { UnknownDataSourceError, useWidgetData, type QueryFailure } from './use-widget-data';
import type { ReactWidgetType } from './widget-type';

function Message({
  icon,
  children,
  tone,
  action,
}: {
  icon: ReactNode;
  children: ReactNode;
  tone?: 'error';
  action?: ReactNode;
}) {
  return (
    <div
      role="status"
      className="tl:flex tl:min-h-full tl:flex-col tl:items-center tl:justify-center tl:gap-2 tl:p-2 tl:text-center tl:text-sm tl:text-muted-foreground"
    >
      <span className={cn(tone === 'error' && 'tl:text-destructive')}>{icon}</span>
      <div className="tl:flex tl:flex-col tl:gap-1">{children}</div>
      {action}
    </div>
  );
}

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
  editing?: boolean;
  onRemove?: () => void;
  /** Opens the wizard for this widget. Not offered for a type that isn't registered. */
  onEdit?: () => void;
  /** Moves or resizes the tile by grid cells, from the keyboard. */
  onNudge?: (nudge: Nudge) => void;
  /** Id of the element that explains the keyboard controls. */
  keyboardHintId?: string;
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Drag handle, edit and remove buttons shown in each tile's header while editing. */
function EditControls({
  title,
  onEdit,
  onRemove,
  onNudge,
  keyboardHintId,
}: { title: string } & Omit<EditProps, 'editing'>) {
  const { labels } = useDashboardContext();
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const arrow = ARROWS[event.key];
    if (!arrow || !onNudge || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const [x, y] = arrow;
    onNudge(event.shiftKey ? { dw: x, dh: y } : { dx: x, dy: y });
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
        className={cn(buttonClass, 'tl:size-8 tl:text-muted-foreground tl:hover:text-destructive')}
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
  editing,
  ...editProps
}: { widget: WidgetInstance; type: ReactWidgetType } & EditProps) {
  const { labels } = useDashboardContext();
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
  const canRefresh = parsed.success && (state.status === 'success' || state.status === 'error');
  const title = widget.title ?? type.name;
  const refreshButton = editing ? (
    <EditControls title={title} {...editProps} />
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

  let body: ReactNode;
  if (!parsed.success) {
    body = (
      <Message tone="error" icon={<AlertTriangle aria-hidden size={18} />}>
        {labels.invalidOptions}
      </Message>
    );
  } else if (state.status === 'loading') {
    body = (
      <Message icon={<Loader2 aria-hidden size={18} className="tl:animate-spin" />}>
        {labels.loading}
      </Message>
    );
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
    body = (
      <Component
        widget={widget}
        options={parsed.data}
        data={state.data}
        isRefreshing={state.isRefreshing}
      />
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
export function WidgetTile({
  widget,
  editing,
  ...editProps
}: { widget: WidgetInstance } & EditProps) {
  const { widgetTypes, labels } = useDashboardContext();
  const type = widgetTypes.get(widget.type);
  if (!type) {
    return (
      <TileFrame
        title={widget.title}
        actions={
          editing ? (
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
  return <KnownWidget widget={widget} type={type} editing={editing} {...editProps} />;
}
