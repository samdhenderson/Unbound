/**
 * @module sidepanel/components/rules/builder/preview/scopeCopy
 * @description The group-scoped preview's words: the picker's label, the walk's progress, how a
 * stopped walk is marked, and the reasons behind the marks the scope band shows.
 *
 * @remarks
 * - Keyed by codes and counts. Nothing branches on a string here.
 * - Group names are tenant data, rendered by React.
 *
 * @see docs/claims.md
 */
import { pluralize } from '../../../../../shared/utils/plural';
import {
  FULL_PROFILE_CEILING,
  MAX_SCOPED_MEMBERS,
  type GroupScopeStop,
  type ScopeMode,
} from '../../../../hooks/useGroupScopedPreview';

const MEMBERS = { one: 'member', other: 'members' };

/** The picker's label. */
export const SCOPE_PICKER_LABEL = 'Preview within a group';

/** The band's member count: "1,240 members". */
export function memberCountText(n: number): string {
  return pluralize(n, MEMBERS);
}

/** A stopped walk's reach: "4,000 of 18,400 read", or "4,000 read" with no count. */
export function readOfText(read: number, memberCount: number | null): string {
  return memberCount === null
    ? `${read.toLocaleString()} read`
    : `${read.toLocaleString()} of ${memberCount.toLocaleString()} read`;
}

/** The count could not be read. */
export function sizeFailedText(name: string): string {
  return `The member count of ${name} could not be read from Okta, so it is not offered. Pick it again or pick another group.`;
}

/** The badge on a group above the sanity cap. */
export const TOO_LARGE_WORD = 'Too large';

/** Above the sanity cap. */
export function tooLargeText(name: string, memberCount: number): string {
  return `${name} has ${pluralize(memberCount, MEMBERS)}, more than the ${MAX_SCOPED_MEMBERS.toLocaleString()} a preview holds. Pick a smaller group.`;
}

/** Okta reported no member count. */
export function unreportedCountText(name: string): string {
  return `Okta did not report the member count of ${name}, so the read is quoted as one walk.`;
}

/** The walk's progress. */
export function scopeProgressText(name: string, read: number, memberCount: number | null): string {
  return memberCount === null
    ? `Reading ${name}: ${pluralize(read, MEMBERS)} read.`
    : `Reading ${name}: ${read.toLocaleString()} of ${pluralize(memberCount, MEMBERS)} read.`;
}

/** The ceiling a mode's walk stops at. */
const CEILING: Record<ScopeMode, number> = {
  full: FULL_PROFILE_CEILING,
  projected: MAX_SCOPED_MEMBERS,
};

/** A stopped walk's badge word. `finished` has none. */
export const STOP_WORD: Record<Exclude<GroupScopeStop, 'finished'>, string> = {
  capped: 'At limit',
  cancelled: 'Cancelled',
  failed: 'Failed',
  'rows-dropped': 'Rows dropped',
};

/** Why a stopped walk states no total, behind its badge. */
export function stopReasonText(stop: Exclude<GroupScopeStop, 'finished'>, mode: ScopeMode): string {
  switch (stop) {
    case 'capped':
      return `The read stopped at the ${CEILING[mode].toLocaleString()}-member limit, so no total is stated.`;
    case 'cancelled':
      return 'The read was cancelled, so no total is stated.';
    case 'failed':
      return 'A request failed, so no total is stated.';
    case 'rows-dropped':
      return 'Some rows from Okta did not validate, so no total is stated.';
  }
}

/** An edit reads attributes the projection dropped. */
export function staleAttributesText(name: string, missing: readonly string[]): string {
  const list = missing.map((attribute) => `user.${attribute}`).join(', ');
  return `This condition reads ${list}, ${missing.length === 1 ? 'which was' : 'which were'} not kept when ${name} was read. Re-read the group to decide it.`;
}
