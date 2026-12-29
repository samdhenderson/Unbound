/** Tests for landing a requested text in the Users search. */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useUsersSearchRequest } from './useUsersSearchRequest';

function run(request: string | null, searchQuery: string, isRoot = true, shownBefore = true) {
  const calls: string[] = [];
  const state = {
    nav: { isRoot } as never,
    searchQuery,
    setSearchQuery: (text: string) => calls.push(`set ${text}`),
    clearSearch: () => calls.push('clear'),
    retrySearch: () => calls.push('retry'),
  };
  const onRequestOpened = vi.fn();
  const { rerender } = renderHook(
    (props: { isActive: boolean; request: string | null }) =>
      useUsersSearchRequest({ state, onRequestOpened, ...props }),
    { initialProps: { isActive: shownBefore, request: null as string | null } },
  );
  rerender({ isActive: true, request });
  return { calls, onRequestOpened };
}

describe('useUsersSearchRequest', () => {
  it('clears what was open before filling the box', () => {
    const { calls, onRequestOpened } = run('ada@example.com', 'grace', false);
    expect(calls).toEqual(['clear', 'set ada@example.com']);
    expect(onRequestOpened).toHaveBeenCalledTimes(1);
  });

  it('runs the search again when the same text is already in the box', () => {
    expect(run('ada@example.com', 'ada@example.com').calls).toEqual(['retry']);
  });

  it('leaves the same text to the search the tab runs on being shown', () => {
    const { calls, onRequestOpened } = run('ada@example.com', 'ada@example.com', true, false);
    expect(calls).toEqual([]);
    expect(onRequestOpened).toHaveBeenCalledTimes(1);
  });

  it('does nothing without a request', () => {
    const { calls, onRequestOpened } = run(null, 'grace');
    expect(calls).toEqual([]);
    expect(onRequestOpened).not.toHaveBeenCalled();
  });
});
