/**
 * @module sidepanel/hooks/useUsersSearchRequest
 * @description Fulfils a one-shot request to show the Users search with given text in it.
 *
 * @see docs/architecture.md
 */
import { useEffect, useRef } from 'react';
import type { UseUsersTabStateReturn } from './useUsersTabState';

interface UseUsersSearchRequestOptions {
  state: Pick<
    UseUsersTabStateReturn,
    'nav' | 'searchQuery' | 'setSearchQuery' | 'clearSearch' | 'retrySearch'
  >;
  /** Whether the Users tab is on screen. */
  isActive: boolean;
  request: string | null;
  onRequestOpened?: () => void;
}

/** Pop to the search, put the text in the box, then clear the request. */
export function useUsersSearchRequest({
  state,
  isActive,
  request,
  onRequestOpened,
}: UseUsersSearchRequestOptions): void {
  const { nav, searchQuery, setSearchQuery, clearSearch, retrySearch } = state;
  const wasActive = useRef(false);
  useEffect(() => {
    const alreadyShown = wasActive.current;
    wasActive.current = isActive;
    if (!request) return;
    if (nav.isRoot && searchQuery === request) {
      // The same text changes nothing in the box, so the debounce would not run it again,
      // unless the tab is only now being shown, which runs it by itself.
      if (alreadyShown) retrySearch();
    } else {
      clearSearch();
      setSearchQuery(request);
    }
    onRequestOpened?.();
  }, [
    request,
    isActive,
    nav.isRoot,
    searchQuery,
    setSearchQuery,
    clearSearch,
    retrySearch,
    onRequestOpened,
  ]);
}
