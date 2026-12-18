/**
 * @module shared/rules/unevaluableReasonText
 * @description Plain-language sentences for the reasons a rule expression could not be
 * evaluated here. Reach for it to say why a clause was not evaluated.
 *
 * @remarks
 * - Shared so `ClauseLedger`, the blast-radius report and every other consumer say the same
 *   thing about the same reason code.
 * - No sentence reads as "the user did not qualify": a clause this panel declines to evaluate
 *   is not evaluated, never failed. Rendering them in a danger palette would restate in colour
 *   what the words avoid saying.
 * - Reason codes are non-sensitive constants. The expression text and resolved values beside
 *   them are end-user-controllable tenant data and must never be logged.
 */
import type { RuleUnevaluableReason } from '../ruleEvaluator';

/** Reason code → the sentence shown to an admin. */
export const UNEVALUABLE_REASON_TEXT: Record<RuleUnevaluableReason, string> = {
  empty: 'This rule carries no condition expression, so there was nothing to check.',
  'too-long': 'The condition is longer than this panel will analyze.',
  'parse-error': 'The condition could not be parsed here.',
  'unsupported-operator': 'Uses an operator this panel cannot evaluate.',
  'concat-non-string':
    'Joins with + a value whose text Okta does not pin (a whole number prints as 5 or 5.0, a missing value as null or nothing), so no verdict is given.',
  'group-membership-fn': "Needs the user's full group list, which this panel does not have.",
  'regex-unsupported-syntax':
    'Uses a regular expression with syntax this panel does not implement, so it was not run.',
  'regex-too-complex':
    'The regular expression or the text it reads is past the size this panel will run, so it was not run.',
  'regex-match-mode':
    'The regular expression matches part of the text but not all of it, and Okta does not document which it needs, so no verdict is given.',
  'csv-list':
    'Reads comma-separated text as a list. Okta documents that for text written in the call, not for an attribute, and not how items are trimmed or typed, so no verdict is given.',
  'null-ordering':
    'Orders a missing value. SpEL puts it below every value and Okta may stop on it instead, and the two give different answers, so no verdict is given.',
  'separator-not-found':
    'Looks for a separator the text does not hold. Okta answers text or null there, and the two give different answers, so no verdict is given.',
  'chained-comparison':
    'Chains comparisons without parentheses (a < b == c), which SpEL rejects, so no verdict is given.',
  'replace-target':
    'Calls String.replaceFirst with text that reads differently as a pattern and as plain text, so no verdict is given.',
  'unknown-fn': 'Calls a function this panel cannot evaluate.',
  'fn-arity': 'Calls a function with an unexpected number of arguments.',
  'unsupported-node': 'Uses a form of expression this panel cannot evaluate.',
  'operand-type': "A value's type does not fit the comparison, so no verdict was reached.",
  'negation-operand-type':
    'Negates text, a number or a list; Okta does not document what ! does with one, so no verdict is given.',
  'field-not-fetched':
    'Reads an Okta account field this panel does not have for this user, so the check was not run.',
  'top-level-field':
    'Reads an account field as user.<name>. Okta documents no direct read of one in a group rule, so no verdict is given.',
  'internal-property':
    'Calls user.getInternalProperty with something other than a fixed "status" or "id", or for a status Okta does not list for it (DEPROVISIONED is unsupported), so no verdict is given.',
  'may-throw':
    'Reaches a part whose result Okta does not document: a missing value, text where a number is needed, or a missing list position. The answer depends on what Okta does there, so no verdict is given.',
  'not-a-boolean':
    'Uses text, a number or a list where true or false is needed, so no verdict is given.',
  'index-out-of-range':
    'Reads a list item by a negative position; Okta does not document what that returns, so no verdict was reached.',
  'index-not-integer':
    'Reads a list item by a position that is not a whole number, so no verdict was reached.',
  'walk-failed': 'The condition was too deeply nested to analyze.',
};

/**
 * The sentence for one reason code. {@link RuleUnevaluableReason} can grow in
 * `ruleEvaluator`, so a missing entry degrades to a vague-but-true sentence rather
 * than rendering `undefined` at an admin.
 *
 * @param reason - The reason code, or `undefined` when none was reported.
 * @returns A complete sentence, always.
 */
export function unevaluableReasonText(reason: RuleUnevaluableReason | undefined): string {
  if (reason === undefined) return 'This panel could not evaluate the condition.';
  return UNEVALUABLE_REASON_TEXT[reason] ?? 'This panel could not evaluate the condition.';
}
