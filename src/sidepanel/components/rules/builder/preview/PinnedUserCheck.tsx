/**
 * @module sidepanel/components/rules/builder/preview/PinnedUserCheck
 * @description The draft condition tested against one user: the picker row (any user, the one
 * open in the Okta tab by default), then the load status or the same {@link RuleUserReport} the
 * rule rung shows, which follows every edit.
 *
 * @remarks
 * - Rendered only while an Okta tab is connected. With none there is nothing to read, so the
 *   block is omitted rather than shown disabled.
 */
import React from 'react';
import type { GroupNameResolver } from '../../../shared';
import QualificationSubjectStatus from '../../../qualification/QualificationSubjectStatus';
import RuleUserReport from '../../../qualification/RuleUserReport';
import UserCheckPicker from '../../../qualification/UserCheckPicker';
import type { PinnedUserView } from './usePinnedUserCheck';

/** Props for {@link PinnedUserCheck}. */
export interface PinnedUserCheckProps {
  /** The test user's state. Never `null` here, because the caller omits the block. */
  view: NonNullable<PinnedUserView>;
  /** Open the user picker. */
  onChoose: () => void;
  /** Read the chosen user. Absent omits Check. */
  onCheck?: () => void;
  /** Read a failed user again. */
  onRetry?: () => void;
  /** Names group ids in the ledger. */
  resolveGroupName?: GroupNameResolver;
}

/** The test user block. */
const PinnedUserCheck: React.FC<PinnedUserCheckProps> = ({
  view,
  onChoose,
  onCheck,
  onRetry,
  resolveGroupName,
}) => {
  const { chosen, subject, verdict, statusScope } = view;
  return (
    <div className="space-y-(--sp-card)">
      <UserCheckPicker chosen={chosen} subject={subject} onChoose={onChoose} onCheck={onCheck} />
      {subject.status === 'loaded' && verdict && statusScope ? (
        <RuleUserReport
          verdict={verdict}
          user={subject.user}
          groupContext={subject.groupContext}
          resolveGroupName={resolveGroupName}
          draft={{ statusScope, userStatus: subject.user.status }}
        />
      ) : (
        <QualificationSubjectStatus state={subject} onRetry={onRetry} />
      )}
    </div>
  );
};

export default PinnedUserCheck;
