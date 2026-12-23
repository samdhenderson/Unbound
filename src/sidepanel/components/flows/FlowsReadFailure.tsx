/**
 * @module sidepanel/components/flows/FlowsReadFailure
 * @description Flows whose steps did not load, with a way to read them again. `ReadFailureAlert`
 * leaves a lost tab or session to the shell, which speaks for Okta and not Workflows, so those
 * are stated here.
 *
 * @see docs/ux-guidelines.md
 */
import React from 'react';
import type { ReadFailure } from '../../../shared/readFailure';
import { ReadFailureAlert } from '../shared';
import FlowsReadOffer from './FlowsReadOffer';

interface FlowsReadFailureProps {
  subject: string;
  failure: ReadFailure;
  /** How many flows a retry reads. */
  requests: number;
  onRetry: () => void;
}

const FlowsReadFailure: React.FC<FlowsReadFailureProps> = ({
  subject,
  failure,
  requests,
  onRetry,
}) => {
  if (failure.code !== 'no-tab' && failure.code !== 'session-expired') {
    return <ReadFailureAlert subject={subject} failure={failure} onRetry={onRetry} />;
  }
  return (
    <div className="space-y-2">
      <p className="text-sm text-neutral-600">{subject}</p>
      <FlowsReadOffer requests={requests} onRead={onRetry} />
    </div>
  );
};

export default FlowsReadFailure;
