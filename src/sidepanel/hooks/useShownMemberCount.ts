/**
 * @module sidepanel/hooks/useShownMemberCount
 * @description The member count to show for the group being browsed, kept in step with the
 * roster this panel last read or wrote. `null` means it is not known now.
 * @see docs/state-management.md
 */
import { useCallback, useSyncExternalStore } from 'react';
import type { GroupSummary } from '../../shared/types';
import { peekEntry, subscribe } from '../cache/entityCache';
import { shownMemberCount, type RosterCount } from '../cache/groupRosterFacts';
import { cacheKeys } from '../cache/keys';

/**
 * @param group - The group, or `undefined` when none is open.
 * @param lastFullWalkAt - When the org snapshot last walked every group.
 */
export function useShownMemberCount(
  group: Pick<GroupSummary, 'id' | 'memberCount'> | undefined,
  lastFullWalkAt: number | null = null,
): number | null {
  const groupId = group?.id;
  const watch = useCallback(
    (onChange: () => void) =>
      groupId === undefined
        ? () => undefined
        : subscribe(cacheKeys.groupRosterCount(groupId), onChange),
    [groupId],
  );
  // `peekEntry`: the count stands past the entry's TTL; `shownMemberCount` decides when it yields.
  const own = useSyncExternalStore(watch, () =>
    groupId === undefined
      ? null
      : (peekEntry<RosterCount>(cacheKeys.groupRosterCount(groupId))?.data ?? null),
  );
  return shownMemberCount(group?.memberCount ?? null, own, lastFullWalkAt);
}
