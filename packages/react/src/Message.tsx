import type { ReactNode } from 'react';
import { cn } from './lib/utils';

/** A tile's centered state: an icon, a line or two of text and an optional button. */
export function Message({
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
