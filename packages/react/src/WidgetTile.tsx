import { useId, type ReactNode } from 'react';
import * as z4 from 'zod/v4/core';
import type { JsonValue, WidgetInstance } from '@tileloom/core';
import { AlertTriangle, Link2, Loader2, Puzzle } from 'lucide-react';
import { useDashboardContext } from './dashboard-context';
import { cn } from './lib/utils';
import { useWidgetData } from './use-widget-data';
import type { ReactWidgetType } from './widget-type';

function Message({
  icon,
  children,
  tone,
}: {
  icon: ReactNode;
  children: ReactNode;
  tone?: 'error';
}) {
  return (
    <div
      className={cn(
        'tl:flex tl:min-h-full tl:flex-col tl:items-center tl:justify-center tl:gap-2 tl:p-4 tl:text-center tl:text-sm tl:text-muted-foreground',
        tone === 'error' && 'tl:text-destructive',
      )}
    >
      {icon}
      <div>{children}</div>
    </div>
  );
}

function TileFrame({ title, children }: { title?: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <article
      aria-labelledby={title ? headingId : undefined}
      className="tl:flex tl:h-full tl:flex-col tl:overflow-hidden tl:rounded-[var(--tl-radius,0.75rem)] tl:border tl:border-border tl:bg-card tl:text-card-foreground"
    >
      {title && (
        <h3 id={headingId} className="tl:truncate tl:px-4 tl:pt-3 tl:text-sm tl:font-semibold">
          {title}
        </h3>
      )}
      <div className="tl:min-h-0 tl:flex-1 tl:overflow-auto tl:p-4">{children}</div>
    </article>
  );
}

function KnownWidget({ widget, type }: { widget: WidgetInstance; type: ReactWidgetType }) {
  const { labels } = useDashboardContext();
  const state = useWidgetData(widget);
  const options = widget.options ?? ({} as Record<string, JsonValue>);
  const parsed = type.optionsSchema
    ? z4.safeParse(type.optionsSchema, options)
    : { success: true as const, data: options };

  let body: ReactNode;
  if (!parsed.success) {
    body = (
      <Message tone="error" icon={<AlertTriangle aria-hidden size={18} />}>
        {labels.queryFailed}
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
      <Message tone="error" icon={<AlertTriangle aria-hidden size={18} />}>
        {labels.queryFailed}
      </Message>
    );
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
    <TileFrame title={widget.title ?? type.name}>
      <div aria-busy={state.status === 'loading'} className="tl:h-full">
        {body}
      </div>
    </TileFrame>
  );
}

/** One tile: the widget's component with its data, or a placeholder when its type is unknown. */
export function WidgetTile({ widget }: { widget: WidgetInstance }) {
  const { widgetTypes, labels } = useDashboardContext();
  const type = widgetTypes.get(widget.type);
  if (!type) {
    return (
      <TileFrame title={widget.title}>
        <Message icon={<Puzzle aria-hidden size={18} />}>
          {labels.unknownWidgetType(widget.type)}
        </Message>
      </TileFrame>
    );
  }
  return <KnownWidget widget={widget} type={type} />;
}
