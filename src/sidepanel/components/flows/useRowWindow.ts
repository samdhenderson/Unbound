/**
 * @module sidepanel/components/flows/useRowWindow
 * @description Mounts a long list 50 rows at a time, growing as its end scrolls into view, the
 * way the Groups list pages.
 *
 * @see docs/component-primitives.md
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const PAGE = 50;

/** What {@link useRowWindow} returns. */
export interface RowWindow {
  /** How many rows to mount. */
  visible: number;
  /** Rows the next page adds; `0` when every row is mounted. */
  next: number;
  loadMore: () => void;
  /** Goes on an empty element after the rows. */
  sentinelRef: RefObject<HTMLDivElement | null>;
}

/**
 * @param total - Rows in the list.
 * @param criteria - The search, filters and sort as one string: a change starts over.
 */
export function useRowWindow(total: number, criteria: string): RowWindow {
  const [count, setCount] = useState(PAGE);
  const [lastCriteria, setLastCriteria] = useState(criteria);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  if (criteria !== lastCriteria) {
    setLastCriteria(criteria);
    setCount(PAGE);
  }

  const visible = Math.min(count, total);
  const hasMore = visible < total;
  const loadMore = useCallback(() => setCount((current) => current + PAGE), []);

  // Re-observed after each page: an observer reports a crossing once, so a page too short to
  // push the sentinel out of view would otherwise stop the paging.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!hasMore || !node || typeof IntersectionObserver !== 'function') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: '120px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, visible, loadMore]);

  return { visible, next: Math.min(PAGE, total - visible), loadMore, sentinelRef };
}
