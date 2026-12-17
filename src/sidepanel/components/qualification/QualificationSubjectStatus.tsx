/**
 * @module sidepanel/components/qualification/QualificationSubjectStatus
 * @description The non-verdict states of a subject load: a quiet placeholder the height of the
 * answer's first lines while the read runs, and a failed-read alert naming the leg that failed,
 * why, and a Retry when retrying can change the answer.
 *
 * @remarks
 * - Never a verdict. Absent is not zero, and a subject that has not loaded has no answer
 *   to show.
 * - The Check button spins while the read runs, so the placeholder adds no second spinner and
 *   no sentence: it only holds the space, so the card does not jump twice.
 * - `waitingFor` holds the same space while the answer waits on something past the read.
 */
import React from 'react';
import { ReadFailureAlert, Skeleton } from '../shared';
import type { QualificationSubjectState } from '../../hooks/useQualificationSubject';

/** Props for {@link QualificationSubjectStatus}. */
export interface QualificationSubjectStatusProps {
  /** A `loading` or `failed` state; the other states render nothing here. */
  state: QualificationSubjectState;
  /** Loads the same user again; offered as Retry when the failure is retryable. */
  onRetry?: () => void;
  /** What the answer still waits on once the user has loaded, read to assistive tech only. */
  waitingFor?: string;
}

/** The answer's summary line and first clause row, as two quiet bones. */
const AnswerPlaceholder: React.FC<{ label: string }> = ({ label }) => (
  <Skeleton variant="text" size="lg" count={2} label={label} />
);

/**
 * Which leg failed, as the alert's first line. A missing tab is not a failed leg: the shell
 * states it once for the whole panel, so it has no line here and renders nothing.
 */
const FAILED_SUBJECT = {
  'user-not-found': 'The user did not load.',
  'groups-failed': 'The user’s groups did not load.',
} as const;

/** Loading or failed, stated; nothing otherwise. */
const QualificationSubjectStatus: React.FC<QualificationSubjectStatusProps> = ({
  state,
  onRetry,
  waitingFor,
}) => {
  if (state.status === 'loading') {
    return <AnswerPlaceholder label="Reading the user and their groups" />;
  }
  if (state.status === 'loaded' && waitingFor !== undefined) {
    return <AnswerPlaceholder label={waitingFor} />;
  }
  if (state.status === 'failed') {
    if (state.reason === 'no-tab') return null;
    return (
      <ReadFailureAlert
        subject={FAILED_SUBJECT[state.reason]}
        failure={state.failure}
        onRetry={onRetry}
      />
    );
  }
  return null;
};

export default QualificationSubjectStatus;
