/**
 * @module sidepanel/components/rules/builder/preview/usePinnedUserCheck
 * @description The preview's test user: any user the admin picks, defaulting to the user open
 * in the Okta tab, checked against the draft condition.
 *
 * @remarks
 * - Read on a press of Check, never on arrival or on a pick. Detecting a user page costs
 *   nothing; reading the user costs one request and a walk of their groups, so Check carries
 *   that quote (the detected-user rule: admin navigation never fetches on its own).
 * - Once loaded, the verdict is derived from the draft on every render, so it follows each
 *   edit at no cost.
 * - A pick replaces the default; with none, the default follows the Okta tab, and a subject
 *   read for another user is withheld rather than shown under the new name.
 * - The draft is assessed as a synthetic rule: the edited rule (status, exclusions, targets)
 *   with the editor's text as its condition, or a new rule with no exclusions.
 * - The verdict reads the condition and the exclusion list only. The rule's status is not
 *   part of what this check says.
 *
 * @see docs/rule-builder.md
 */
import { useMemo } from 'react';
import type { FormattedRule, MembershipRule, UserInfo } from '../../../../../shared/types';
import { assessRuleForUser } from '../../../../../shared/membership/qualification';
import type { RuleUserVerdict } from '../../../../../shared/membership/qualificationTypes';
import type { UserStatus } from '../../../../../shared/types';
import {
  RULE_CONDITION_FACTS,
  type RuleConditionFacts,
} from '../../../../../shared/rules/ruleConditionFacts';
import type { QualificationSubjectState } from '../../../../hooks/useQualificationSubject';
import { useUserCheckSubject, type ChosenUser } from '../../../../hooks/useUserCheckSubject';
import type { UseUserPickerReturn } from '../../../../hooks/useUserPicker';
import type { StatusScope } from '../../../qualification/qualificationText';

/** The test user's state. `null` when no Okta tab is connected: nothing renders. */
export type PinnedUserView = null | {
  /** The user the draft is tested against, or `null` before one is chosen. */
  readonly chosen: ChosenUser | null;
  /** The chosen user's read. */
  readonly subject: QualificationSubjectState;
  /** The draft's verdict; present exactly when `subject` is loaded. */
  readonly verdict: RuleUserVerdict | null;
  /** Whether a rule reaches a user of the loaded user's status; `null` until loaded. */
  readonly statusScope: StatusScope | null;
};

/** What {@link usePinnedUserCheck} returns. */
export interface PinnedUserCheck {
  view: PinnedUserView;
  /** The user picker behind the field. */
  picker: UseUserPickerReturn;
  /** Read the chosen user; `undefined` with none chosen or no tab. */
  check: (() => void) | undefined;
  /** Read the failed user again. */
  retry: () => void;
}

/** Options for {@link usePinnedUserCheck}. */
export interface UsePinnedUserCheckOptions {
  /** The user open in the Okta tab, or `null`: the default choice. */
  pageUser: UserInfo | null;
  /** The connected Okta tab, or `null`. */
  targetTabId: number | null;
  /** The draft condition. Untrusted; never logged. */
  source: string;
  /** The rule being edited; `null` for a new rule. */
  rule: FormattedRule | null;
  /** Whether the rung is on screen; gates the picker's search. Defaults to `true`. */
  isActive?: boolean;
  /** The Okta behaviours the check rests on; a story varies one. */
  facts?: RuleConditionFacts;
}

/** Whether a rule reaches a user of this status, per the fact's state. */
export function statusScopeOf(status: UserStatus, facts: RuleConditionFacts): StatusScope {
  const scope = facts.defaultStatusScope.state;
  if (scope.status === 'verified') return scope.value.includes(status) ? 'in' : 'out';
  return status === 'ACTIVE' ? 'in' : 'unverified';
}

/** The draft as a rule the qualification engine can assess. */
function draftRule(rule: FormattedRule | null, source: string): MembershipRule {
  const expression = source.trim();
  if (rule) return { ...rule, conditionExpression: expression, conditions: undefined };
  return { id: '', name: '', status: 'INACTIVE', conditionExpression: expression };
}

/**
 * Hold the test user and their verdict on the draft.
 */
export function usePinnedUserCheck({
  pageUser,
  targetTabId,
  source,
  rule,
  isActive = true,
  facts = RULE_CONDITION_FACTS,
}: UsePinnedUserCheckOptions): PinnedUserCheck {
  const fallback = useMemo<ChosenUser | null>(
    () => (pageUser ? { userId: pageUser.userId, name: pageUser.userName || undefined } : null),
    [pageUser],
  );
  const { picker, chosen, subject, check, retry } = useUserCheckSubject({
    targetTabId,
    scopeKey: rule?.id ?? 'new-rule',
    enabled: isActive,
    fallback,
  });

  const names = rule?.allGroupNamesMap;
  const groupNames = useMemo(() => (names ? new Map(Object.entries(names)) : undefined), [names]);
  const draft = useMemo(() => draftRule(rule, source), [rule, source]);

  const view = useMemo((): PinnedUserView => {
    if (targetTabId === null) return null;
    if (subject.status !== 'loaded') return { chosen, subject, verdict: null, statusScope: null };
    return {
      chosen,
      subject,
      verdict: assessRuleForUser(
        draft,
        { user: subject.user, groupContext: subject.groupContext },
        groupNames,
      ),
      statusScope: statusScopeOf(subject.user.status, facts),
    };
  }, [targetTabId, chosen, subject, draft, groupNames, facts]);

  return { view, picker, check, retry };
}
