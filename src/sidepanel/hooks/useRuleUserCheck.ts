/**
 * @module sidepanel/hooks/useRuleUserCheck
 * @description The rule rung's "Check user" verb: a user picker, a qualification subject
 * scoped to the rule, and the verdict of that rule against that subject.
 *
 * @remarks
 * - The verdict is derived, not stored (`useMemo` over the live rule and the held subject), so
 *   a refreshed rule re-answers at once, and a rule change retracts the subject, and with it
 *   the verdict, in the same render.
 */

import { useMemo } from 'react';
import type { FormattedRule } from '../../shared/types';
import { assessRuleForUser } from '../../shared/membership/qualification';
import type { RuleUserVerdict } from '../../shared/membership/qualificationTypes';
import type { QualificationSubjectState } from './useQualificationSubject';
import type { UseUserPickerReturn } from './useUserPicker';
import { useUserCheckSubject, type ChosenUser } from './useUserCheckSubject';

/** Options for {@link useRuleUserCheck}. */
export interface UseRuleUserCheckOptions {
  rule: FormattedRule;
  /** `null` when no Okta tab is available; the verb is then not offered. */
  targetTabId: number | null;
  /** Whether the owning tab is visible; gates the picker's search. */
  enabled: boolean;
}

/** Return shape of {@link useRuleUserCheck}. */
export interface UseRuleUserCheckReturn {
  picker: UseUserPickerReturn;
  /** The user chosen to check; `null` until one is picked. */
  chosen: ChosenUser | null;
  subject: QualificationSubjectState;
  /** Present exactly when the subject is loaded. */
  verdict: RuleUserVerdict | null;
  /** Open the picker. `undefined` with no tab: the verb is omitted, never disabled. */
  openPicker: (() => void) | undefined;
  /**
   * Choose one user by id and read them at once, for a link that arrives naming the
   * user. `undefined` with no tab, like {@link openPicker}.
   */
  checkUser: ((userId: string) => void) | undefined;
  /** Read the chosen user (the section's Check). `undefined` with none chosen or no tab. */
  check: (() => void) | undefined;
  /** Load the failed subject again (the status line's Retry). */
  retry: () => void;
}

/** Hook behind the rule rung's "Check user" verb and its section. */
export function useRuleUserCheck({
  rule,
  targetTabId,
  enabled,
}: UseRuleUserCheckOptions): UseRuleUserCheckReturn {
  const { picker, chosen, subject, check, chooseAndCheck, retry } = useUserCheckSubject({
    targetTabId,
    scopeKey: rule.id,
    enabled,
  });

  const names = rule.allGroupNamesMap;
  const groupNames = useMemo(() => (names ? new Map(Object.entries(names)) : undefined), [names]);

  const verdict = useMemo(
    () =>
      subject.status === 'loaded'
        ? assessRuleForUser(
            rule,
            { user: subject.user, groupContext: subject.groupContext },
            groupNames,
            rule.missingGroupIds,
          )
        : null,
    [rule, subject, groupNames],
  );

  return {
    picker,
    chosen,
    subject,
    verdict,
    openPicker: targetTabId === null ? undefined : picker.open,
    checkUser: targetTabId === null ? undefined : chooseAndCheck,
    check,
    retry,
  };
}
