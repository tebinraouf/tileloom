import type { ComponentProps, ReactNode, Ref } from 'react';
import { Responsive, type Layout, type ResizeHandleAxis } from 'react-grid-layout';

// react-grid-layout's drag-and-resize grid, downloaded the first time someone presses Edit and
// kept for the page's life after that (decision 197). View mode before then is the CSS grid of
// decision 100. Like HostField.tsx (decision 158), this file imports nothing of tileloom's own:
// a shared module would move into a chunk-* file that the initial load counts.

type GridProps = ComponentProps<typeof Responsive>;

const STATIC = { enabled: false } as const;
// No handles at all: react-grid-layout would draw an unstyled one per tile, out of tileloom's
// styles and in reach of the page's CSS (decision 194).
const NO_RESIZE = { enabled: false, handles: [] } as const;
const DRAG = { enabled: true, handle: '.tl-drag-handle' } as const;

function resizeHandle(axis: ResizeHandleAxis, ref: Ref<HTMLElement>) {
  return (
    <span
      ref={ref as Ref<HTMLSpanElement>}
      aria-hidden
      className={`react-resizable-handle react-resizable-handle-${axis} tl:absolute tl:right-1 tl:bottom-1 tl:size-4 tl:cursor-se-resize tl:rounded-br-[var(--tl-radius,0.75rem)] tl:border-r-2 tl:border-b-2 tl:border-foreground/40`}
    />
  );
}

export default function EditGrid({
  editing,
  width,
  layouts,
  breakpoints,
  cols,
  rowHeight,
  onEdited,
  children,
}: {
  editing: boolean;
  width: number;
  layouts: GridProps['layouts'];
  breakpoints: GridProps['breakpoints'];
  cols: GridProps['cols'];
  rowHeight: number;
  /** Called with the breakpoint's layout when a drag or resize ends. */
  onEdited: (items: Layout) => void;
  children: ReactNode;
}) {
  return (
    <Responsive
      width={width}
      layouts={layouts}
      breakpoints={breakpoints}
      cols={cols}
      rowHeight={rowHeight}
      margin={[12, 12]}
      containerPadding={[0, 0]}
      dragConfig={editing ? DRAG : STATIC}
      resizeConfig={editing ? { enabled: true, handleComponent: resizeHandle } : NO_RESIZE}
      onDragStop={onEdited}
      onResizeStop={onEdited}
    >
      {children}
    </Responsive>
  );
}
