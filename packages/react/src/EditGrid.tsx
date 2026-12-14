import {
  forwardRef,
  useLayoutEffect,
  type ComponentProps,
  type HTMLAttributes,
  type ReactElement,
  type Ref,
  type RefObject,
} from 'react';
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

/**
 * A tile's cell. react-grid-layout replaces the cell's ref with its own, so the cell takes in
 * the element its tile is drawn into here (`adopt`). react-grid-layout also starts a drag from a
 * React `mousedown` handler on the cell. The tile is drawn through a portal (decision 197),
 * whose React events go to where the portal is rendered and never reach this cell, so the
 * handler listens to the browser's own event instead, which bubbles up from the tile.
 */
const Cell = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & { adopt: (cell: HTMLElement) => void }
>(function Cell({ adopt, onMouseDown, ...props }, ref) {
  useLayoutEffect(() => {
    const cell = (ref as RefObject<HTMLDivElement>).current!;
    adopt(cell);
    cell.addEventListener('mousedown', onMouseDown as unknown as EventListener);
    // The handler is the same function for the cell's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={ref} {...props} />;
});

export default function EditGrid({
  editing,
  width,
  layouts,
  breakpoints,
  cols,
  rowHeight,
  onEdited,
  adopt,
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
  /** Puts a tile's own element, which holds its contents, into its cell. */
  adopt: (cell: HTMLElement) => void;
  /** The cells, keyed by widget id. */
  children: ReactElement<HTMLAttributes<HTMLDivElement>>[];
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
      {children.map((cell) => (
        <Cell key={cell.key} {...cell.props} adopt={adopt} />
      ))}
    </Responsive>
  );
}
