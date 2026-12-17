/**
 * @module sidepanel/components/rules/ImpactReadButton
 * @description The impact read's two-line button: **Preview impact** before a read, **Refresh**
 * after, **Retry** after a failure, each with its cost as the second line, and **Cancel** while
 * reading. Shared by the targets card's foot and the deactivation confirm.
 *
 * @remarks
 * - One box in every state: a fixed-width wrapper holds the slot, sized for "Preview impact" and
 *   the quote at a rule's 100-group ceiling.
 * - The label is the accessible name in every state; the cost is the description, and the
 *   reason replaces it while the read cannot run.
 *
 * @see docs/features.md
 */
import React from 'react';
import { Button } from '../shared';
import { costPhrase, costSentence } from '../../selection/verbs/costSentence';
import type { VerbCost } from '../../selection/verbs/types';
import type { RuleImpactStatus } from '../../hooks/useRuleImpact';

/** The button's labels, by state. */
const IMPACT_READ_LABEL: Record<RuleImpactStatus, string> = {
  idle: 'Preview impact',
  done: 'Refresh',
  error: 'Retry',
  loading: 'Cancel',
};

/** Props for {@link ImpactReadButton}. */
export interface ImpactReadButtonProps {
  status: RuleImpactStatus;
  /** What one read spends. */
  quote: VerbCost;
  onRead: () => void;
  onCancel: () => void;
  /** Why no read can be made now; stands the button down. */
  unavailableReason?: string;
}

/** The read button. */
const ImpactReadButton: React.FC<ImpactReadButtonProps> = ({
  status,
  quote,
  onRead,
  onCancel,
  unavailableReason,
}) => (
  <span data-impact-read className="inline-flex w-36 shrink-0">
    {status === 'loading' ? (
      <Button
        size="sm"
        variant="secondary"
        fullWidth
        sublabel="Reading"
        title="Stop this read."
        onClick={onCancel}
      >
        {IMPACT_READ_LABEL.loading}
      </Button>
    ) : (
      <Button
        size="sm"
        variant="secondary"
        fullWidth
        sublabel={costPhrase(quote)}
        title={costSentence(quote)}
        unavailableReason={unavailableReason}
        onClick={onRead}
      >
        {IMPACT_READ_LABEL[status]}
      </Button>
    )}
  </span>
);

export default ImpactReadButton;
