/**
 * @module sidepanel/hooks/useUserAccessReload
 * @description Re-reads what one user has, their groups and then their apps, after a write that
 * may have moved it or a press of Refresh.
 * @see docs/state-management.md
 */
import { useCallback } from 'react';
import { getOrFetch, invalidate, peekEntry } from '../cache/entityCache';
import { cacheKeys } from '../cache/keys';
import type { OktaUser } from '../../shared/types';
import { useOktaApi } from './useOktaApi';
import type { UserAppsResult } from './useOktaApi/userOperations';

interface UseUserAccessReloadOptions {
  targetTabId?: number;
  loadMemberships: (user: OktaUser, options?: { force?: boolean }) => Promise<void>;
}

interface UseUserAccessReloadReturn {
  /** Re-read the groups, then the apps. Pass the user the write produced: rules are judged on it. */
  reloadAccess: (user: OktaUser) => Promise<void>;
  /**
   * Drop the user's app list, and re-read it only if it had been read before. A list nobody
   * opened stays unread, so its count stays absent rather than costing a walk.
   */
  reloadApps: (userId: string) => void;
}

export function useUserAccessReload({
  targetTabId,
  loadMemberships,
}: UseUserAccessReloadOptions): UseUserAccessReloadReturn {
  const { getUserApps } = useOktaApi({ targetTabId: targetTabId ?? null });

  const reloadApps = useCallback(
    (userId: string) => {
      const key = cacheKeys.userApps(userId);
      const wasRead = peekEntry<UserAppsResult>(key) !== null;
      invalidate(key);
      // Through the cache, so an open pane's own re-read joins this one.
      // `getUserApps` never rejects: a failed walk is `complete: false`.
      if (wasRead) void getOrFetch<UserAppsResult>(key, () => getUserApps(userId));
    },
    [getUserApps],
  );

  const reloadAccess = useCallback(
    async (user: OktaUser) => {
      invalidate(cacheKeys.userMemberships(user.id));
      await loadMemberships(user, { force: true });
      // After the groups, not beside them: a group is what grants the app.
      reloadApps(user.id);
    },
    [loadMemberships, reloadApps],
  );

  return { reloadAccess, reloadApps };
}
