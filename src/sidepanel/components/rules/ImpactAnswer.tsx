/**
 * @module sidepanel/components/rules/ImpactAnswer
 * @description The impact read's answer: how many members this rule alone holds, or the short
 * withheld word with its reason. Shared by the targets card's foot and the deactivation confirm.
 *
 * @remarks
 * - Absent is not zero: before a read, after a failure, and with no rules to compare against,
 *   the slot holds a word from `WITHHELD_WORD`, never `0`.
 * - The count says nothing about what turning the rule off does to these members
 *   (`shared/membership/ruleImpact`).
 *
 * @see docs/claims.md
 */
import React from 'react';
import { ReasonMark } from '../shared';
import WithheldMark from './builder/preview/WithheldMark';
import { WITHHELD_WORD } from './builder/preview/previewCopy';
import type { RuleImpactView } from '../../hooks/useRuleImpact';
import { readFailureText } from '../shared/readFailureText';
import { EMPTY_INVENTORY_TEXT } from './impactCopy';
import { pluralNoun } from '../../../shared/utils/plural';

const BY_HAND_TEXT = 'Okta doesn’t report which of these were also added by hand.';

/** Props for {@link ImpactAnswer}. */
export interface ImpactAnswerProps {
  view: RuleImpactView;
  /** `lg` is the card's headline; `sm` sits in a confirm row. */
  size?: 'sm' | 'lg';
  /** Why no read can be made, stated on an unread answer. */
  unavailableReason?: string;
}

/** The answer for a state. */
const ImpactAnswer: React.FC<ImpactAnswerProps> = ({ view, size = 'lg', unavailableReason }) => {
  switch (view.status) {
    case 'idle':
      return <WithheldMark word={WITHHELD_WORD.notRead} reason={unavailableReason} size={size} />;
    case 'loading':
      return (
        <>
          <span
            aria-hidden="true"
            className={`skeleton block rounded ${size === 'lg' ? 'h-7 w-24' : 'h-5 w-16'}`}
          />
          <span className="sr-only">Reading</span>
        </>
      );
    case 'error':
      return (
        <WithheldMark
          word={WITHHELD_WORD.notRead}
          reason={readFailureText(view.failure ?? { code: 'unreported' })}
          size={size}
          tone="danger"
        />
      );
    case 'done': {
      const summary = view.summary;
      if (!summary) return null;
      if (summary.emptyRuleInventory) {
        return (
          <WithheldMark word={WITHHELD_WORD.stated} reason={EMPTY_INVENTORY_TEXT} size={size} />
        );
      }
      const members = summary.distinctMemberCount;
      return (
        // The card stacks the count over its roster, so one slot holds it at any width.
        <span
          className={
            size === 'lg'
              ? 'flex flex-col items-start'
              : 'flex flex-wrap items-baseline gap-x-(--sp-inline)'
          }
        >
          <span
            tabIndex={-1}
            data-impact-count
            className={`font-semibold text-neutral-900 tabular-nums outline-none ${
              size === 'lg' ? 'text-2xl leading-8' : 'text-sm'
            }`}
          >
            {summary.totalHeldSolely.toLocaleString()}
          </span>
          <ReasonMark reason={BY_HAND_TEXT} tone="plain">
            <span className="text-sm text-neutral-600 tabular-nums">
              of {members.toLocaleString()} {pluralNoun(members, 'member')}
            </span>
          </ReasonMark>
        </span>
      );
    }
  }
};

export default ImpactAnswer;
