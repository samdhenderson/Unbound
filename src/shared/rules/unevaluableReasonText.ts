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

/** Reason code → the sentence shown to an admin. `unknown-fn` names its function when it can. */
export const UNEVALUABLE_REASON_TEXT: Record<RuleUnevaluableReason, string> = {
  empty: 'The rule has no condition to check.',
  'too-long': 'The condition is longer than this panel reads.',
  'parse-error': 'The condition could not be parsed here.',
  'unsupported-operator': 'Uses an operator this panel does not evaluate, such as -, *, / or %.',
  'concat-non-string':
    'Joins with + a value Okta does not pin as text: a whole number prints as 5 or 5.0, a missing value as null or nothing.',
  'group-membership-fn': "Needs the user's full group list, which this panel does not have.",
  'regex-unsupported-syntax': 'Uses regular-expression syntax this panel does not run.',
  'regex-too-complex': 'The regular expression or its text is past the size this panel runs.',
  'regex-match-mode': 'Matches only part of the text; Okta does not document whether that counts.',
  'csv-list':
    'Reads comma-separated text as a list where a quote, an empty item, or splitting an attribute at its commas changes the answer.',
  'group-name-case':
    'Compares a group name where letter case, accents or spaces change the answer. Okta was seen ignoring ASCII letter case in isMemberOfGroupName, and nothing more.',
  'null-ordering':
    'Orders a missing value. Okta was seen ordering one below a number, which does not settle this comparison.',
  'separator-not-found':
    'Calls String.substringBefore with a separator the text does not hold. Okta was seen not answering the whole text, which does not settle this comparison.',
  'concat-null':
    'Joins a missing value with +. Okta was seen not reading it as empty text, which does not settle this comparison.',
  'chained-comparison': 'Chains comparisons without parentheses (a < b == c), which SpEL rejects.',
  'strict-equality':
    'Uses === or !==. Okta refuses === when the rule is saved, and SpEL has no !==.',
  semicolon: 'Contains a semicolon. Okta refuses this rule when it is saved.',
  'matches-operator': 'Uses matches. Okta refuses it in a group rule when the rule is saved.',
  'refused-function': 'Calls a function Okta refuses in a group rule when the rule is saved.',
  'internal-property-name':
    'Calls user.getInternalProperty for a name other than "status" or "id". Okta refused "created" there when the rule was saved.',
  'profile-path': 'Reads user.profile. Okta refuses this rule when it is saved; write user.<name>.',
  'condition-not-boolean':
    'Uses a value that is not true or false as a condition. Okta refused text there when the rule was saved.',
  'stray-comma': 'Has a comma outside any call or list, which SpEL does not allow.',
  'replace-target':
    'Calls String.replaceFirst with text that reads differently as a pattern and as plain text.',
  'unknown-fn': 'Calls a function this panel does not evaluate.',
  'fn-arity': 'Calls a function with a number of arguments it does not take.',
  'unsupported-node': 'Uses a form of expression this panel cannot evaluate.',
  'operand-type': 'Compares or passes values of unlike types, such as text and a number.',
  'list-equality': 'Compares a list with == or !=, which this panel does not evaluate.',
  'attribute-shape':
    'Reads an attribute holding an object or a nested list, which this panel does not read.',
  'empty-target': 'Calls String.replace with an empty target, which this panel does not evaluate.',
  'negation-operand-type':
    'Negates a number, a list or text such as "true", which Okta was not seen doing.',
  'field-not-fetched': 'Reads an account field this panel does not have for this user.',
  'top-level-field':
    'Reads an account field as user.<name>. Okta refused user.status and user.id written this way when the rule was saved; use user.getInternalProperty.',
  'internal-property':
    'Calls user.getInternalProperty with a name that is not fixed text, or for a status Okta does not list for it, such as DEPROVISIONED.',
  'may-throw':
    'Reaches a part whose result Okta does not document: a missing value, text where a number is needed, or a missing list position.',
  'not-a-boolean': 'Uses text, a number or a list where true or false is needed.',
  'index-out-of-range':
    'Reads a list item that is not there: at a negative position, past the end, or of a missing list. Okta does not document its value.',
  'index-not-integer': 'Reads a list item at a position that is not a whole number.',
  'walk-failed': 'The condition was too deeply nested to analyze.',
};

/** The longest function name a sentence prints. */
export const FUNCTION_NAME_MAX_CHARS = 60;

/**
 * Whether a callee name is printed: short, and only letters, digits, `_`, `$` and `.`, so no
 * invisible or direction-changing character reaches the sentence.
 */
const printableName = (name: string): boolean =>
  name.length <= FUNCTION_NAME_MAX_CHARS && /^[A-Za-z0-9_$.]+$/.test(name);

/**
 * The sentence for one reason code. {@link RuleUnevaluableReason} can grow in
 * `ruleEvaluator`, so a missing entry degrades to a vague-but-true sentence rather
 * than rendering `undefined` at an admin.
 *
 * @param reason - The reason code, or `undefined` when none was reported.
 * @param functionName - The function an `unknown-fn` or `refused-function` names, from the result's typed field.
 *   **Untrusted:** render escaped. A long name, or one with other characters, is not printed.
 * @returns A complete sentence, always.
 */
export function unevaluableReasonText(
  reason: RuleUnevaluableReason | undefined,
  functionName?: string,
): string {
  if (reason === undefined) return 'This panel could not evaluate the condition.';
  if (reason === 'unknown-fn' && functionName !== undefined && printableName(functionName)) {
    return `Calls ${functionName}, which this panel does not evaluate.`;
  }
  if (reason === 'refused-function' && functionName !== undefined && printableName(functionName)) {
    return `Calls ${functionName}. Okta refuses it in a group rule when the rule is saved.`;
  }
  return UNEVALUABLE_REASON_TEXT[reason] ?? 'This panel could not evaluate the condition.';
}
