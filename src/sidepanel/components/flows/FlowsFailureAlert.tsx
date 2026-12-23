/**
 * @module sidepanel/components/flows/FlowsFailureAlert
 * @description Reads that failed against Workflows, in one alert: what did not load, why when
 * every failure has the same reason, and the one step that can change it.
 *
 * @remarks
 * - `ReadFailureAlert` leaves an ended session and a missing tab to the panel top. That speaks
 *   for the Okta tab, not the Workflows one, so this alert states both.
 *
 * @see docs/ux-guidelines.md
 */
import React from 'react';
import { AlertMessage } from '../shared';
import { readFailureText } from '../shared/readFailureText';
import { isRetryable, type ReadFailure } from '../../../shared/readFailure';
import type { WorkflowsTabState } from '../../flows/flowsStore';
import { workflowsTabAction } from './workflowsTabAction';

/** Props for {@link FlowsFailureAlert}. */
export interface FlowsFailureAlertProps {
  /** What did not load, as a sentence. */
  subject: string;
  failures: readonly ReadFailure[];
  tab: WorkflowsTabState;
  /** Read them again. Omit it where another control on screen does. */
  onRetry?: () => void;
  /** Bring the Workflows tab forward, or open one. */
  onOpenWorkflows: () => void;
}

/** The two failures a Workflows tab that is ready again can answer. */
const waitsOnTab = ({ code }: ReadFailure) => code === 'session-expired' || code === 'no-tab';

const reasonText = (failure: ReadFailure): string => {
  if (failure.code === 'session-expired') return 'Your Workflows session ended.';
  if (failure.code === 'no-tab') return 'No Workflows tab was open in this window.';
  return readFailureText(failure);
};

/** One alert for a set of failed Workflows reads. */
const FlowsFailureAlert: React.FC<FlowsFailureAlertProps> = ({
  subject,
  failures,
  tab,
  onRetry,
  onOpenWorkflows,
}) => {
  const reasons = new Set(failures.map(reasonText));
  const canChange = failures.some((failure) => isRetryable(failure) || waitsOnTab(failure));
  const retry = onRetry && canChange ? { label: 'Retry', onClick: onRetry } : undefined;
  return (
    <AlertMessage
      message={{
        text: subject,
        detail: reasons.size === 1 ? [...reasons][0] : undefined,
        type: 'danger',
      }}
      action={canChange ? (workflowsTabAction(tab, onOpenWorkflows) ?? retry) : undefined}
    />
  );
};

export default FlowsFailureAlert;
