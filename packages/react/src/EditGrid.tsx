import {
  forwardRef,
  useLayoutEffect,
  useState,
  type ComponentProps,
  type HTMLAttributes,
  type ReactElement,
  type Ref,
  type RefObject,
} from 'react';
import {
  getBreakpointFromWidth,
  Responsive,
  type Layout,
  type ResizeHandleAxis,
} from 'react-grid-layout';

// react-grid-layout's drag-and-resize grid, downloaded the first time someone presses Edit and
// kept for the page's life after that (decision 197). View mode before then is the CSS grid of
// decision 100. Like HostField.tsx (decision 158), this file imports nothing of tileloom's own:
// a shared module would move into a chunk-* file that the initial load counts.

type GridProps = ComponentProps<typeof Responsive>;

function resizeHandle(axis: ResizeHandleAxis, ref: Ref<HTMLElement>) {
  return (
    <span
      ref={ref as Ref<HTMLSpanElement>}
      aria-hidden
      className={`react-resizable-handle react-resizable-handle-${axis} tl:absolute`}
    />
  );
}

/**
 * A tile's cell. react-grid-layout replaces the cell's ref with its own, so the cell takes in
 * the element its tile is drawn into here (`host`). react-grid-layout also starts a drag from a
 * React `mousedown` handler on the cell. The tile is drawn through a portal (decision 197),
 * whose React events go to where the portal is rendered and never reach this cell, so the
 * handler listens to the browser's own event instead, which bubbles up from the tile.
 */
const Cell = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & { host: HTMLElement }>(
  function Cell({ host, onMouseDown, ...props }, ref) {
    useLayoutEffect(() => {
      // Always an object ref: react-grid-layout makes it with useRef and hands the same one to
      // react-draggable as its `nodeRef`, which takes only an object ref.
      const cell = (ref as RefObject<HTMLDivElement>).current!;
      cell.append(host);
      cell.addEventListener('mousedown', onMouseDown as unknown as EventListener);
      // The handler is the same function for the cell's life.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <div ref={ref} {...props} />;
  },
);

export default function EditGrid({
  editing,
  onEdited,
  host,
  children,
  ...grid
}: {
  editing: boolean;
  width: number;
  layouts: NonNullable<GridProps['layouts']>;
  breakpoints: NonNullable<GridProps['breakpoints']>;
  cols: GridProps['cols'];
  rowHeight: number;
  /** Called with the breakpoint's layout when a drag or resize ends and changed it. */
  onEdited: (items: Layout) => void;
  /** The element a tile's contents are drawn into, by widget id. */
  host: (id: string) => HTMLElement;
  /** The cells, keyed by widget id. */
  children: ReactElement<HTMLAttributes<HTMLDivElement>>[];
}) {
  // Noted as the grid arrives, while the CSS grid's cells still hold the tiles' elements:
  // where everything in them is scrolled to, and where focus is. The elements leave the page
  // for a moment when those cells go, which sets every scroll position in them back to 0
  // without a `scroll` event, so a virtualized list would keep its rows for the old position
  // and show none, and takes focus away. Once the cells have taken the elements in, the
  // positions are put back, which fires the event, and focus goes back to the same element
  // without scrolling. When it was Try again, which is marked aria-disabled while it waits and
  // goes as the grid arrives, focus goes to the first tile's move handle
  // rather than to `<body>` (decision 197). Edit, which also goes, is left to the dashboard.
  const [innerRef] = useState(() => {
    const focused = document.activeElement as HTMLElement;
    // Put back as properties, not with `scrollTo`: jsdom has no `scrollTo`, and a host's own
    // tests that press Edit run there.
    const scrolls = children.flatMap((cell) =>
      [...host(cell.key!).querySelectorAll('*')].map(
        (el) => [el, { scrollTop: el.scrollTop, scrollLeft: el.scrollLeft }] as const,
      ),
    );
    return (grid: HTMLDivElement | null) => {
      if (!grid) return;
      for (const [el, at] of scrolls) Object.assign(el, at);
      (focused.isConnected || !focused.hasAttribute('aria-disabled')
        ? focused
        : grid.querySelector<HTMLElement>('.tl-drag-handle')
      )?.focus({ preventScroll: true });
    };
  });
  // A drag or resize that ends where it started changes nothing, and adds no undo step.
  const stopped = (items: Layout) => {
    const shown = grid.layouts[getBreakpointFromWidth(grid.breakpoints, grid.width)] ?? [];
    const changed = items.some((item) => {
      const before = shown.find((old) => old.i === item.i);
      return (
        !before ||
        before.x !== item.x ||
        before.y !== item.y ||
        before.w !== item.w ||
        before.h !== item.h
      );
    });
    if (changed) onEdited(items);
  };
  return (
    <Responsive
      {...grid}
      innerRef={innerRef}
      margin={[12, 12]}
      containerPadding={[0, 0]}
      dragConfig={{ enabled: editing, handle: '.tl-drag-handle' }}
      // Outside edit mode no handles at all: react-grid-layout would draw one per tile even
      // with resizing off (decision 194). The settings are built per render, like the drag
      // settings: react-grid-layout takes them apart into plain values.
      resizeConfig={{
        enabled: editing,
        handles: editing ? ['se'] : [],
        handleComponent: resizeHandle,
      }}
      onDragStop={stopped}
      onResizeStop={stopped}
    >
      {children.map((cell) => (
        <Cell key={cell.key} {...cell.props} host={host(cell.key!)} />
      ))}
    </Responsive>
  );
}
