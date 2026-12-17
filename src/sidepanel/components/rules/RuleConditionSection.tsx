/**
 * @module sidepanel/components/rules/RuleConditionSection
 * @description The rule detail rung's *When* card: the condition, the profile attributes it
 * reads, and when Okta created and last updated the rule.
 *
 * @remarks
 * - The way into the condition builder is the strip's primary verb (`RuleActionBar`), so this card
 *   holds no button of its own.
 * - While a draft of this rule's condition is held, the card says so and offers **Discard**; the
 *   strip's verb resumes it.
 * - The dates are one quiet line at the card's foot. The header states no timestamps
 *   (`docs/page-shell.md`); a date that cannot be read is left out.
 *
 * @see docs/action-bars.md
 */
import React from 'react';
import { Button, DetailSection, RawExpressionWell, type GroupNameResolver } from '../shared';
import { formatCalendarDate, getRelativeTime } from '../../../shared/utils/dateFormat';
import type { FormattedRule } from '../../../shared/types';
import type { RuleMatchResult } from '../../../shared/ruleEvaluator';
import RuleAttributeChips from './RuleAttributeChips';

/** Props for {@link RuleConditionSection}. */
export interface RuleConditionSectionProps {
  /** The rule being browsed. */
  rule: FormattedRule;
  /** The condition's verdict for the subject in scope; absent until one is chosen. */
  result?: RuleMatchResult;
  /** Names the group ids inside the condition. */
  resolveGroupName?: GroupNameResolver;
  /** Whether a draft of this rule's condition is held. */
  hasDraft?: boolean;
  /** Drop the held draft. Required for the notice to offer **Discard**. */
  onDiscardDraft?: () => void;
}

/** Created and Updated on one line; a date that cannot be read is left out. */
const RuleDates: React.FC<{ created?: string; updated?: string }> = ({ created, updated }) => {
  const createdAgo = getRelativeTime(created);
  const updatedAgo = getRelativeTime(updated);
  if (!createdAgo && !updatedAgo) return null;
  return (
    <p className="mt-(--sp-card) text-xs text-neutral-600">
      {createdAgo && created && <span>Created {formatCalendarDate(created)}</span>}
      {createdAgo && updatedAgo && <span aria-hidden="true"> · </span>}
      {updatedAgo && updated && (
        <span>
          Updated {formatCalendarDate(updated)} ({updatedAgo})
        </span>
      )}
    </p>
  );
};

/** The *When* card. */
const RuleConditionSection: React.FC<RuleConditionSectionProps> = ({
  rule,
  result,
  resolveGroupName,
  hasDraft = false,
  onDiscardDraft,
}) => (
  <DetailSection title="When">
    {hasDraft && (
      <div className="mb-(--sp-card) flex flex-wrap items-center justify-between gap-(--sp-inline) rounded-md border border-primary-highlight bg-info-light px-(--sp-card) py-1.5">
        <p className="text-sm text-primary-dark">Unsaved draft of this condition</p>
        {onDiscardDraft && (
          <Button variant="ghost" size="sm" onClick={onDiscardDraft}>
            Discard
          </Button>
        )}
      </div>
    )}

    {/* The footer states the condition's verdict only once a subject is checked. */}
    <RawExpressionWell
      expression={rule.conditionExpression || rule.condition}
      result={result}
      resolveGroupName={resolveGroupName}
    />

    {rule.userAttributes.length > 0 && (
      <div className="mt-(--sp-card) flex flex-wrap items-baseline gap-x-(--sp-field) gap-y-1">
        <p className="text-xs text-neutral-600">Reads</p>
        <RuleAttributeChips attributes={rule.userAttributes} />
      </div>
    )}

    <RuleDates created={rule.created} updated={rule.lastUpdated} />
  </DetailSection>
);

export default RuleConditionSection;
