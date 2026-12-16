/**
 * @module sidepanel/components/rules/RuleUserCheckSection
 * @description The rule rung's answer to "does this user qualify?": a `DetailSection` holding the
 * picker row, then the load status or the {@link RuleUserReport}.
 *
 * @remarks
 * - Mounted only once a user is chosen, so the rung stays subjectless until asked.
 */
import React from 'react';
import { DetailSection, type GroupNameResolver } from '../shared';
import QualificationSubjectStatus from '../qualification/QualificationSubjectStatus';
import RuleUserReport from '../qualification/RuleUserReport';
import UserCheckPicker from '../qualification/UserCheckPicker';
import type { QualificationSubjectState } from '../../hooks/useQualificationSubject';
import type { ChosenUser } from '../../hooks/useUserCheckSubject';
import type { RuleUserVerdict } from '../../../shared/membership/qualificationTypes';

/** Props for {@link RuleUserCheckSection}. */
export interface RuleUserCheckSectionProps {
  /** The chosen user. The caller mounts this only while one is. */
  chosen: ChosenUser;
  /** The chosen user's read. */
  subject: QualificationSubjectState;
  /** Present exactly when `subject.status === 'loaded'`. */
  verdict: RuleUserVerdict | null;
  resolveGroupName?: GroupNameResolver;
  /** Open the user picker. */
  onChoose: () => void;
  /** Read the chosen user. Absent omits Check. */
  onCheck?: () => void;
  /** Loads the failed subject again; the status line offers it as Retry. */
  onRetry?: () => void;
}

/** The rule rung's per-user section. */
const RuleUserCheckSection: React.FC<RuleUserCheckSectionProps> = ({
  chosen,
  subject,
  verdict,
  resolveGroupName,
  onChoose,
  onCheck,
  onRetry,
}) => (
  <DetailSection title="Check user">
    <div className="space-y-(--sp-card)">
      <UserCheckPicker chosen={chosen} subject={subject} onChoose={onChoose} onCheck={onCheck} />
      {subject.status === 'loaded' && verdict ? (
        <RuleUserReport
          verdict={verdict}
          user={subject.user}
          groupContext={subject.groupContext}
          resolveGroupName={resolveGroupName}
        />
      ) : (
        <QualificationSubjectStatus state={subject} onRetry={onRetry} />
      )}
    </div>
  </DetailSection>
);

export default RuleUserCheckSection;
