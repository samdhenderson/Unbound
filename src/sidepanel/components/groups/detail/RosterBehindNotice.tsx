/**
 * @module sidepanel/components/groups/detail/RosterBehindNotice
 * @description Says that Okta's member list, as last read, still held people it had confirmed
 * removing. It sits above the group page's tabs, because every pane that needs the roster waits.
 * @see docs/state-management.md
 */
import React from 'react';
import { AlertMessage } from '../../shared';
import { pluralize } from '../../../../shared/utils/plural';
import { formatReadAt } from '../../members/formatReadAt';
import type { ProvisionalRoster } from '../../../hooks/useGroupSource';

const REMOVED_MEMBER = { one: 'removed member', other: 'removed members' };

interface RosterBehindNoticeProps {
  roster: Extract<ProvisionalRoster, { kind: 'behind' }>;
  /** Read the list now. Absent with no Okta tab connected. */
  onReadAgain?: () => void;
}

const RosterBehindNotice: React.FC<RosterBehindNoticeProps> = ({ roster, onReadAgain }) => (
  <AlertMessage
    live="status"
    className="mb-(--sp-rung)"
    message={{
      type: roster.rereading ? 'info' : 'warning',
      text: `As read at ${formatReadAt(roster.readAt)}, Okta’s member list still showed ${pluralize(roster.stillListed, REMOVED_MEMBER)}.`,
      detail: roster.rereading
        ? 'Okta confirmed the removal. Reading the list again.'
        : 'Okta confirmed the removal. Read the list again to see who is in the group now.',
    }}
    // Kept while reading, so pressing it does not drop keyboard focus.
    action={onReadAgain ? { label: 'Read again', onClick: onReadAgain } : undefined}
  />
);

export default RosterBehindNotice;
