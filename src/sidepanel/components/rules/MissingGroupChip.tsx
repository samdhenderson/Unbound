/**
 * @module sidepanel/components/rules/MissingGroupChip
 * @description A rule target id the org has no group for, such as a rule assigning users
 * into a group that was deleted: the id struck through, and a **Deleted** badge.
 *
 * @remarks
 * - Distinct from the id-only mode of {@link EntityLink}. That
 *   mode says the view has not learned the name. This chip says there is nothing left to
 *   name.
 * - Rendered only when the group walk finished, so it is a proven answer and takes a
 *   danger badge. Its reason rides on the badge's `ReasonMark`, reachable by keyboard and touch.
 */
import React from 'react';
import { Badge, ReasonMark } from '../shared';

/** Why the badge reads Deleted. */
export const DELETED_REASON =
  'No group in this org has this id. The rule still lists it and adds nobody to it.';

/** Props for {@link MissingGroupChip}. */
export interface MissingGroupChipProps {
  /** The id the rule still lists. */
  groupId: string;
}

/** The chip for a rule target with no group behind it. */
const MissingGroupChip: React.FC<MissingGroupChipProps> = ({ groupId }) => (
  <span className="inline-flex max-w-full flex-wrap items-center gap-x-(--sp-inline) gap-y-1">
    <span className="min-w-0 font-mono text-xs break-all text-neutral-600 line-through">
      <span className="sr-only">Group </span>
      {groupId}
    </span>
    <ReasonMark reason={DELETED_REASON} tone="plain">
      <Badge variant="danger">Deleted</Badge>
    </ReasonMark>
  </span>
);

export default MissingGroupChip;
