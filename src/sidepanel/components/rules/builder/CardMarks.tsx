/**
 * @module sidepanel/components/rules/builder/CardMarks
 * @description The trailing slot of a builder card's header: its badges and count, in one row,
 * in the same place on every card.
 *
 * @see docs/rule-builder.md
 */
import React from 'react';
import { Badge, ReasonMark } from '../../shared';
import { copyOnlyReasonText, type CopyOnlyReason } from './ruleBuilderSave';
import type { RuleConditionFacts } from '../../../../shared/rules/ruleConditionFacts';

/**
 * The header row of marks. It holds a 24px row even when empty, and each mark is 24px tall, so
 * every card's body starts at the same offset whatever its header carries.
 */
const CardMarks: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div
    data-card-marks=""
    className="flex min-h-6 flex-wrap items-center justify-end gap-2 *:min-h-6"
  >
    {children}
  </div>
);

/** **Copy only**: the condition can be copied but not saved here, with the reason reachable. */
export const CopyOnlyBadge: React.FC<{ reason: CopyOnlyReason; facts?: RuleConditionFacts }> = ({
  reason,
  facts,
}) => (
  <ReasonMark tone="plain" reason={copyOnlyReasonText(reason, facts)}>
    <Badge variant="warning">Copy only</Badge>
  </ReasonMark>
);

export default CardMarks;
