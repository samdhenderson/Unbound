/**
 * @module sidepanel/components/rules/RuleActionBar
 * @description The rule detail rung's verb strip, for a single rule.
 *
 * @remarks
 * - It follows `UserActionBar`'s reference shape: the entity plus one callback per verb in, the
 *   `ActionDescriptor[]` out. `ActionBar` owns **More**.
 * - The row leads with the way into the condition builder, which acts on the whole rule and is
 *   the `primary`. It reads **Draft condition** wherever the builder could not save a changed
 *   condition (`ruleBuilderSave.conditionEntryLabel`), and **Resume draft** while a draft is held.
 * - The lifecycle verb (Deactivate or Activate) sits on the row after it: each undoes the other,
 *   so it is a reversible verb (`docs/action-bars.md`). Its confirm states the consequence
 *   (`RuleLifecycleConfirms`). A Broken rule gets neither, because Okta neither activates nor
 *   deactivates an `INVALID` rule.
 * - The page's reads (impact, the user check) are cards with their own buttons, so the row holds
 *   no read. **Delete rule** is absent: `deleteGroupRule` is reachable only as the retire half of a
 *   merge.
 */
import React from 'react';
import { ActionBar, type ActionDescriptor } from '../shared';
import { conditionEntryLabel } from './builder/ruleBuilderSave';
import { useRuleConditionFacts } from './builder/useRuleConditionFacts';
import type { FormattedRule } from '../../../shared/types';

/** Props for {@link RuleActionBar}. */
export interface RuleActionBarProps {
  /** The rule being browsed. */
  rule: FormattedRule;
  /** Open the condition builder on this rule. Omitted, the row offers no builder. */
  onEditCondition?: () => void;
  /** Whether a draft of this rule's condition is held. */
  hasConditionDraft?: boolean;
  /** Whether the disclosure tier is open. Owned by the tab, so it collapses on a rung change. */
  tierOpen: boolean;
  onTierOpenChange: (open: boolean) => void;
  /** True while a confirmed lifecycle write is in flight. */
  isLifecycleLoading?: boolean;
  /** Arm the activation confirm. */
  onRequestActivate: () => void;
  /** Arm the deactivation confirm. */
  onRequestDeactivate: () => void;
  /** Defaults to `true`; pass `false` in a story, where there is nothing to scroll. */
  sticky?: boolean;
}

/** The lifecycle verb valid for this status, or none for a Broken rule. */
function lifecycleAction(
  rule: FormattedRule,
  loading: boolean,
  onRequestActivate: () => void,
  onRequestDeactivate: () => void,
): ActionDescriptor | null {
  switch (rule.status) {
    case 'ACTIVE':
      return {
        id: 'deactivate',
        label: 'Deactivate rule',
        icon: 'pause',
        loading,
        onClick: onRequestDeactivate,
      };
    case 'INACTIVE':
      return {
        id: 'activate',
        label: 'Activate rule',
        icon: 'bolt',
        loading,
        onClick: onRequestActivate,
      };
    case 'INVALID':
      return null;
  }
}

/**
 * The rule detail rung's action strip.
 *
 * @example
 * ```tsx
 * <RuleActionBar rule={rule} onEditCondition={openBuilder} tierOpen={tierOpen}
 *   onTierOpenChange={setTierOpen} {...lifecycleHandlers} />
 * ```
 */
const RuleActionBar: React.FC<RuleActionBarProps> = ({
  rule,
  onEditCondition,
  hasConditionDraft = false,
  tierOpen,
  onTierOpenChange,
  isLifecycleLoading = false,
  onRequestActivate,
  onRequestDeactivate,
  sticky = true,
}) => {
  const entryLabel = conditionEntryLabel(rule.status, useRuleConditionFacts());
  const lifecycle = lifecycleAction(
    rule,
    isLifecycleLoading,
    onRequestActivate,
    onRequestDeactivate,
  );
  const actions: ActionDescriptor[] = [
    ...(onEditCondition
      ? [
          {
            id: 'edit-condition',
            label: hasConditionDraft ? 'Resume draft' : entryLabel,
            icon: 'pencil',
            variant: 'primary',
            onClick: onEditCondition,
          } satisfies ActionDescriptor,
        ]
      : []),
    ...(lifecycle ? [lifecycle] : []),
  ];

  return (
    <ActionBar
      ariaLabel={`Actions for ${rule.name}`}
      sticky={sticky}
      actions={actions}
      tierOpen={tierOpen}
      onTierOpenChange={onTierOpenChange}
      testId="rule-action-bar"
    />
  );
};

export default RuleActionBar;
