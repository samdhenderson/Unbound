/**
 * @module sidepanel/cache/groupRosterFacts
 * @description What this panel knows about a group's roster beyond the roster itself: which
 * removals Okta confirmed, and how many members the last roster read or written holds.
 *
 * @remarks
 * - Okta's member list can trail a write it has confirmed. A read that still lists a member
 *   removed moments ago is not the current roster, and {@link countStillListed} is how a reader
 *   finds out. Rows are never filtered with it: a reader waits or says so.
 * - Both facts live in `entityCache`, so they share its subscriptions and its bound.
 *
 * @see docs/state-management.md
 */
import type { OktaUser } from '../../shared/types';
import { peek, peekEntry, setEntry } from './entityCache';
import { cacheKeys } from './keys';

/**
 * How long a confirmed removal is held against what Okta lists. Past it, Okta's list is the
 * answer, because someone else may have added the person back.
 */
export const REMOVAL_CHECK_MS = 2 * 60 * 1000;

/** How long the panel's own count stands against a newer full walk of the org's groups. */
const COUNT_PRECEDENCE_MS = 5 * 60 * 1000;

/** A group's member count as this panel last read or wrote it. */
export interface RosterCount {
  /** `null` while the roster is known to have changed and has not been read since. */
  count: number | null;
  /** Epoch millis when it was recorded. */
  at: number;
  /** `true` while a page shows the roster this counts, so the count beside it must match. */
  onScreen?: boolean;
}

const heldRemovals = (groupId: string): readonly string[] =>
  peek<readonly string[]>(cacheKeys.confirmedRemovals(groupId)) ?? [];

const heldCount = (groupId: string): RosterCount | null =>
  peekEntry<RosterCount>(cacheKeys.groupRosterCount(groupId))?.data ?? null;

function writeCount(groupId: string, count: number | null): void {
  const fact: RosterCount = { count, at: Date.now(), onScreen: heldCount(groupId)?.onScreen };
  setEntry(cacheKeys.groupRosterCount(groupId), fact);
}

/**
 * Keep a group's own count ahead of the snapshot's while a page shows the roster it counts.
 *
 * @returns Lets go of it, when the roster leaves the screen.
 */
export function holdRosterCount(groupId: string): () => void {
  const mark = (onScreen: boolean): void => {
    const own = heldCount(groupId);
    if (own) setEntry(cacheKeys.groupRosterCount(groupId), { ...own, onScreen });
  };
  mark(true);
  return () => mark(false);
}

/** Record a removal. The group's count is unknown until its roster is read or rewritten. */
function noteConfirmedRemoval(groupId: string, userId: string): void {
  setEntry(cacheKeys.confirmedRemovals(groupId), [...new Set([...heldRemovals(groupId), userId])], {
    ttl: REMOVAL_CHECK_MS,
  });
  writeCount(groupId, null);
}

/** Drop one removal, because the person was added back. */
function forgetConfirmedRemoval(groupId: string, userId: string): void {
  const held = heldRemovals(groupId);
  if (!held.includes(userId)) return;
  setEntry(
    cacheKeys.confirmedRemovals(groupId),
    held.filter((id) => id !== userId),
    { ttl: REMOVAL_CHECK_MS },
  );
}

/** Record one membership write Okta confirmed. Every such write reports here (`useOktaApi`). */
export function recordMemberMove(groupId: string, userId: string, move: 'added' | 'removed'): void {
  if (move === 'removed') noteConfirmedRemoval(groupId, userId);
  else forgetConfirmedRemoval(groupId, userId);
}

/** How many of these members Okta confirmed removing from the group moments ago. */
export function countStillListed(groupId: string, members: readonly OktaUser[]): number {
  const removed = new Set(heldRemovals(groupId));
  return removed.size === 0 ? 0 : members.filter((member) => removed.has(member.id)).length;
}

/** Record the count of a complete roster, or that it is unknown when the roster trails a removal. */
export function recordRoster(groupId: string, members: readonly OktaUser[]): void {
  writeCount(groupId, countStillListed(groupId, members) > 0 ? null : members.length);
}

/**
 * The member count to show for a group: the panel's own when it has one, else the org
 * snapshot's. A full walk of the org's groups well after the panel's own read wins, unless the
 * roster it counts is on screen: the count then waits, like the list, for Refresh.
 *
 * @param snapshotCount - The count on the snapshot's group row, or `null` when unread.
 * @param own - What this panel last recorded, or `null`.
 * @param lastFullWalkAt - When the snapshot last walked every group, or `null`.
 */
export function shownMemberCount(
  snapshotCount: number | null,
  own: RosterCount | null,
  lastFullWalkAt: number | null,
): number | null {
  if (own === null) return snapshotCount;
  if (own.onScreen) return own.count;
  if (lastFullWalkAt !== null && lastFullWalkAt > own.at + COUNT_PRECEDENCE_MS)
    return snapshotCount;
  return own.count;
}
