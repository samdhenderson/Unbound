/**
 * @module sidepanel/components/rules/RuleUserCheckSection
 * @description The rule rung's answer to "does this user qualify?": a `DetailSection` holding the
 * picker row, then the load status or the {@link RuleUserReport}.
 *
 * @remarks
 * - Mounted whenever an Okta tab can serve the read. Choosing a user reads nothing; only
 *   **Check** spends the quoted read.
 * - Its target rows are headed by membership, so the page's one *Then add to groups* heading
 *   stays on the targets card. It offers no Raw expression switch: the *When* card above shows
 *   the expression.
 */
import React from 'react';
import { DetailSection, type GroupNameResolver } from '../shared';
import QualificationSubjectStatus from '../qualification/QualificationSubjectStatus';
import RuleUserReport from '../qualification/RuleUserReport';
import UserCheckPicker from '../qualification/UserCheckPicker';
import type { QualificationSubjectState } from '../../hooks/useQualificationSubject';
import type { ChosenUser } from '../../hooks/useUserCheckSubject';
import type { RuleUserVerdict } from '../../../shared/membership/qualificationTypes';

/** The heading over the checked user's target rows. */
export const MEMBERSHIP_TITLE = 'Their membership today';

/** Props for {@link RuleUserCheckSection}. */
export interface RuleUserCheckSectionProps {
  /** The chosen user, or `null` before one is picked. */
  chosen: ChosenUser | null;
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
          targetsTitle={MEMBERSHIP_TITLE}
          rawSwitch={false}
        />
      ) : (
        <QualificationSubjectStatus state={subject} onRetry={onRetry} />
      )}
    </div>
  </DetailSection>
);

export default RuleUserCheckSection;
