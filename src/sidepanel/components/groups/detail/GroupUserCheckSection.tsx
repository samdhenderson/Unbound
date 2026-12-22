/**
 * @module sidepanel/components/groups/detail/GroupUserCheckSection
 * @description The group rung's answer to "why isn't X a member?": a `DetailSection` holding
 * the picker row, then the load status or the {@link GroupUserReport}. Check spins until the
 * feeding rules have loaded too, so the wait needs no line of its own.
 *
 * @remarks
 * - Mounted between the strip and the tabs. The panes are conditionally rendered, so a
 *   pane-local mount would die on a tab switch.
 */
import React from 'react';
import { DetailSection, type GroupNameResolver } from '../../shared';
import GroupUserReport from '../../qualification/GroupUserReport';
import QualificationSubjectStatus from '../../qualification/QualificationSubjectStatus';
import UserCheckPicker from '../../qualification/UserCheckPicker';
import type { GroupUserCheck } from '../../../hooks/useGroupUserCheck';
import type { QualificationSubjectState } from '../../../hooks/useQualificationSubject';
import type { ChosenUser } from '../../../hooks/useUserCheckSubject';

/** Props for {@link GroupUserCheckSection}. */
export interface GroupUserCheckSectionProps {
  /** The chosen user. The caller mounts this only while one is. */
  chosen: ChosenUser;
  /** The chosen user's read. */
  subject: QualificationSubjectState;
  check: GroupUserCheck;
  resolveGroupName?: GroupNameResolver;
  /** Open the user picker. */
  onChoose: () => void;
  /** Read the chosen user. Absent omits Check. */
  onCheck?: () => void;
  /** Loads the failed subject again; the status line offers it as Retry. */
  onRetry?: () => void;
}

/** The group rung's per-user section. */
const GroupUserCheckSection: React.FC<GroupUserCheckSectionProps> = ({
  chosen,
  subject,
  check,
  resolveGroupName,
  onChoose,
  onCheck,
  onRetry,
}) => (
  <DetailSection title="Check user">
    <div className="space-y-(--sp-card)">
      <UserCheckPicker
        chosen={chosen}
        subject={subject}
        onChoose={onChoose}
        onCheck={onCheck}
        busy={subject.status === 'loaded' && check.kind !== 'verdict'}
      />
      {subject.status === 'loaded' && check.kind === 'verdict' ? (
        <GroupUserReport
          verdict={check.verdict}
          user={subject.user}
          groupContext={subject.groupContext}
          resolveGroupName={resolveGroupName}
        />
      ) : (
        <QualificationSubjectStatus
          state={subject}
          onRetry={onRetry}
          waitingFor="Waiting for the feeding rules to load"
        />
      )}
    </div>
  </DetailSection>
);

export default GroupUserCheckSection;
