import type { RefObject } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';

/**
 * Lists and tables longer than this render only the items in view. Shorter ones render every
 * item, so browser search and screen readers see them all.
 */
export const VIRTUALIZE_AFTER = 100;

export interface VirtualWindow {
  virtual: boolean;
  /** Indexes of the items to render. */
  indexes: number[];
  /** Space to leave before and after them, in pixels. */
  padTop: number;
  padBottom: number;
}

/** Which of `count` items to render inside `scroller`, each about `itemHeight` pixels tall. */
export function useVirtualWindow(
  count: number,
  scroller: RefObject<HTMLElement | null>,
  itemHeight: number,
): VirtualWindow {
  const virtual = count > VIRTUALIZE_AFTER;
  // TanStack Virtual returns functions that React Compiler can't memoize safely. tileloom
  // doesn't ship compiler output, so the warning only says this hook isn't optimized.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scroller.current,
    estimateSize: () => itemHeight,
    overscan: 10,
    enabled: virtual,
  });
  if (!virtual) {
    return {
      virtual,
      indexes: Array.from({ length: count }, (_, i) => i),
      padTop: 0,
      padBottom: 0,
    };
  }
  const items = virtualizer.getVirtualItems();
  return {
    virtual,
    indexes: items.map((item) => item.index),
    padTop: items[0]?.start ?? 0,
    padBottom: virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0),
  };
}
