/**
 * @module shared/ruleEvaluator
 * @description The best-effort client-side evaluator for Okta group-rule expressions. Reach for
 * {@link tryEvaluateRuleExpression} (three outcomes) or {@link tryEvaluateRuleExpressionDetailed}
 * (the same outcomes plus the reason code).
 *
 * @remarks
 * - Syntax is parsed by [`jsep`](https://github.com/EricSmekens/jsep), an AST-only expression
 *   parser that performs no evaluation and generates no code, configured for Okta's dialect in
 *   `shared/rules/ruleParser`. Semantics are ours: the AST is walked against an explicit
 *   allow-list of operators and Okta Expression Language functions
 *   ({@link SUPPORTED_FUNCTIONS}).
 * - Anything outside that allow-list resolves to "unevaluable", never to a guess and never to
 *   `eval`/`new Function` (which the MV3 extension CSP forbids anyway). Rule expressions come
 *   from the Okta API and are treated as untrusted input.
 * - Three-valued (Kleene) logic is used throughout: an operand the evaluator cannot resolve
 *   poisons only the parts of the expression that depend on it, so `unresolvable || true` is
 *   still `true` and `unresolvable && false` is still `false`. This is what lets
 *   {@link tryEvaluateRuleExpression} promise it will never answer `no-match` when it merely
 *   failed to understand the expression.
 * - Group-membership functions are answered only against a caller-supplied group list
 *   ({@link GROUP_MEMBERSHIP_FUNCTIONS}). The regex variant runs its tenant-authored pattern
 *   through the linear-time engine in `shared/rules/safeRegex` rather than a `RegExp`.
 *   App-context (`app.*`) expressions cannot be resolved client-side at all.
 * - Parsing is memoised in a bounded, FIFO-evicting cache. Cached ASTs are shared across calls
 *   and users, so both walks treat them as strictly read-only.
 * - There is no boolean entry point: a two-valued API collapses "did not match" into "could not
 *   tell", which membership attribution would read as a manual add.
 *
 * @see docs/rule-expression.md
 */

import type jsep from 'jsep';
import { createLogger } from './utils/logger';
import {
  MAX_EXPRESSION_LENGTH,
  WORD_OPERATOR_SYMBOL,
  WORD_UNARY_OPERATORS,
  operatorSymbol,
  isBraceList,
  isElvisExpression,
  isParenthesised,
  heldSemicolon,
  heldStrayComma,
  type ElvisExpression,
  parseOktaExpression,
} from './rules/ruleParser';
import { csvListReadings, textRenderings } from './rules/csvList';
import {
  compileSafeRegex,
  matchCompiled,
  type CompiledSafeRegex,
  type SafeRegexDeclineReason,
} from './rules/safeRegex';
import type { OktaUser } from './types';

const log = createLogger('RuleEvaluator');

/**
 * Every unary *negation* operator this evaluator understands, symbolic and word
 * forms. Unary minus is handled separately, and only for a numeric literal.
 *
 * Exported so `shared/rules/explainExpression` recognises the same negations: a
 * missed negation is a description that says the opposite of the rule.
 */
export const RULE_NEGATION_OPERATORS: ReadonlySet<string> = new Set(['!', ...WORD_UNARY_OPERATORS]);

/** Module-internal alias of {@link RULE_NEGATION_OPERATORS}. */
const NEGATION_OPERATORS = RULE_NEGATION_OPERATORS;

/** A scalar an expression operand can resolve to. */
type ExprScalar = string | number | boolean | null;

/**
 * A value an expression operand can resolve to.
 *
 * Arrays are modelled because Okta allows a multi-valued profile attribute in a
 * group-rule condition, and a joined `String(raw)` would answer confidently
 * wrong. They are one level deep and scalar-valued; a nested array is a shape
 * Okta's rule surface does not produce and this module does not guess at.
 */
type ExprValue = ExprScalar | readonly ExprScalar[];

/**
 * A value an expression operand can resolve to: the public alias of the
 * evaluator's internal operand type.
 *
 * Values come from the user's Okta profile, so they are PII: render them, never
 * log them. A multi-valued attribute resolves to a real array, never a joined
 * string, so a surface must format it as a list rather than `String(value)`.
 */
export type RuleExprValue = ExprValue;

/**
 * Why the evaluator declined to answer: the payload behind an `unevaluable`
 * outcome, and behind a `not-evaluated` clause in the explainer.
 *
 * Every code is a **non-sensitive constant**: reason codes are safe to log,
 * expression text and resolved values are not.
 *
 * - `empty`: the expression was empty or whitespace-only.
 * - `too-long`: longer than {@link MAX_EXPRESSION_LENGTH}; rejected before parsing.
 * - `parse-error`: jsep could not parse it.
 * - `unsupported-operator`: a binary operator outside {@link SUPPORTED_BINARY_OPERATORS}
 *   (`-`, `*`, `/`, `%`), or a unary minus whose argument is not a numeric literal
 *   (`-user.x`, `-(expr)`, `-"a"`).
 * - `concat-non-string`: a `+` that is not text joined to text whose answer depends on
 *   how a number or a missing value renders (`"F" + 5` reads `F5` or `F5.0`; `"F" + null`
 *   reads `Fnull` or `F`), or that joins a list or two non-text values. Okta documents
 *   `+` only as string concatenation.
 * - `group-membership-fn`: a {@link GROUP_MEMBERSHIP_FUNCTIONS} call made without
 *   a {@link RuleGroupContext}; answering it needs the user's full group list.
 * - `regex-unsupported-syntax`: `isMemberOfGroupNameRegex` or `matches` was given a
 *   pattern the safe engine does not implement (lookaround, a backreference) or cannot
 *   parse at all. Declined, never approximated.
 * - `regex-too-complex`: the pattern or the text is past one of the engine's
 *   hard caps (length, state count, step budget), so the check did not run.
 * - `regex-match-mode`: matching the whole text and matching a part of it disagree, and
 *   Okta does not document which `matches`, or `isMemberOfGroupNameRegex` with a counted
 *   repetition or `(?i)`, reads.
 * - `csv-list`: comma-separated text in an `Arrays.*` list slot whose answer depends on
 *   how it is split, trimmed or typed, which Okta does not document, or text from an
 *   attribute, which Okta's note does not cover: unconverted, the rule stops.
 * - `replace-target`: `String.replaceFirst` whose answer depends on whether its target
 *   is a regular expression or literal text.
 * - `null-ordering`: an ordering with `null` that SpEL's comparator makes `true`
 *   (`user.x < 3`); Okta may stop instead.
 * - `separator-not-found`: `substringAfter` or `substringBefore` without its separator,
 *   where the value readings (text, `null`) answer differently.
 * - `chained-comparison`: two comparisons chained without parentheses (`a < b == c`),
 *   which SpEL's grammar rejects; withholds the whole rule wherever it sits.
 * - `strict-equality`: `===` or `!==`, which jsep reads and SpEL does not have; withholds
 *   the whole rule wherever it sits.
 * - `semicolon`: a `;` outside a string, which jsep drops and SpEL does not have; withholds
 *   the whole rule.
 * - `stray-comma`: a leading or trailing `,` outside any call or list, which jsep drops and
 *   SpEL does not allow; withholds the whole rule.
 * - `unknown-fn`: a call outside {@link SUPPORTED_FUNCTIONS}. The result names the
 *   function in `functionName` when the callee has a dotted or bare name.
 * - `fn-arity`: an allow-listed function called with the wrong argument count,
 *   fewer than a variadic function's minimum (`String.join` with no string), or
 *   (for `String.stringSwitch`) trailing arguments that do not come in complete
 *   key/value pairs.
 * - `unsupported-node`: a node shape we do not model (non-`user.*` member
 *   access, a non-string-literal or nested computed key (`user[x]`,
 *   `user["a"]["b"]`), a bare identifier, `this`, a regex literal, a
 *   `Compound`, a list written in square brackets (`[1, 2]`: Okta writes
 *   lists in braces), a list literal nested in a list literal, …).
 * - `operand-type`: allow-listed grammar, but values of unlike types meet: an ordering
 *   of text with a number (`user.department > 5`), or a function, `matches` or a group
 *   function given a type it does not take (`String.startsWith(user.employeeNumber, "4")`).
 * - `list-equality`: a list compared with `==` or `!=`. Okta answers a value there; the
 *   panel does not compare lists, so the gap is ours.
 * - `attribute-shape`: an attribute holding an object, or a list nested in a list, which
 *   the operand model does not carry.
 * - `empty-target`: `String.replace` with an empty target.
 * - `negation-operand-type`: `!` applied to a string, number or list
 *   (`!user.department`). SpEL converts or throws and Okta does not say which, so
 *   no verdict is given.
 * - `field-not-fetched`: a field we do not carry ({@link USER_FIELDS_NOT_FETCHED}),
 *   which withholds the whole rule wherever it is read, or the status or id behind
 *   `user.getInternalProperty` that this response did not carry: a fact about our
 *   request, never about the org, so it declines. An attribute absent from
 *   the *profile* is a different fact. It is `null`, the only way Okta reports "no
 *   value", and resolves rather than declining.
 * - `top-level-field`: `user.<name>` names a top-level account field
 *   ({@link USER_TOP_LEVEL_FIELDS}). Okta documents that a group rule cannot read
 *   `user.status` directly and reads the account through `user.getInternalProperty`.
 *   What Okta does with the read is undocumented (it may refuse the rule), so it
 *   withholds the whole rule wherever it is read.
 * - `internal-property`: `user.getInternalProperty` asked for anything but `"status"`
 *   or `"id"`, or given a non-literal argument (which withholds the whole rule), or a
 *   status outside the values Okta lists (Okta's reference says `DEPROVISIONED` "isn't
 *   supported for this function").
 * - `may-throw`: the walk passed a part Okta may stop on (see {@link ThrowRisk}) and
 *   would otherwise answer `true`, or a missing value read as `null` and as empty text
 *   gives different answers. A stop matches no one, so the readings disagree.
 * - `not-a-boolean`: fully resolved, but not to a boolean, so it is not a
 *   condition (`user.department`, `"Engineering"`), or a string, number or list used
 *   as a truth value under `&&`, `||` or a ternary test.
 * - `index-out-of-range`: an index (`x[n]`, `Arrays.get(x, n)`) is negative. Okta
 *   does not document what it answers there.
 * - `index-not-integer`: an index that is not a whole number (`x[1.5]`).
 * - `walk-failed`: the walk threw (a pathologically nested expression can
 *   exhaust the stack).
 */
export type RuleUnevaluableReason =
  | 'empty'
  | 'too-long'
  | 'parse-error'
  | 'unsupported-operator'
  | 'concat-non-string'
  | 'group-membership-fn'
  | 'regex-unsupported-syntax'
  | 'regex-too-complex'
  | 'regex-match-mode'
  | 'csv-list'
  | 'replace-target'
  | 'null-ordering'
  | 'separator-not-found'
  | 'chained-comparison'
  | 'strict-equality'
  | 'semicolon'
  | 'stray-comma'
  | 'unknown-fn'
  | 'fn-arity'
  | 'unsupported-node'
  | 'operand-type'
  | 'list-equality'
  | 'attribute-shape'
  | 'empty-target'
  | 'negation-operand-type'
  | 'field-not-fetched'
  | 'top-level-field'
  | 'internal-property'
  | 'may-throw'
  | 'not-a-boolean'
  | 'index-out-of-range'
  | 'index-not-integer'
  | 'walk-failed';

/**
 * One group the user belongs to, as the `isMemberOf*` functions need to see it.
 *
 * Both fields are required because the two families of membership function ask
 * different questions of the same list: `isMemberOfGroup` matches on `id`, and
 * every `…Name*` variant matches on `name`.
 */
export interface RuleGroupContextEntry {
  /** Okta group id, matched by the id-taking functions. */
  readonly id: string;
  /** Group display name, matched by the name-taking functions. **Untrusted.** */
  readonly name: string;
}

/**
 * The user's resolved group memberships: **every** group they are in.
 *
 * The list must be complete or the answers are wrong: membership functions answer
 * in both directions, so an unlisted group becomes a confident `false`. The
 * intended source is `GET /api/v1/users/{id}/groups`. Omit the option entirely
 * rather than passing a subset: absent leaves the functions unevaluable.
 */
export type RuleGroupContext = readonly RuleGroupContextEntry[];

/**
 * Everything the evaluation walk needs, as an object rather than positional
 * arguments.
 */
export interface RuleEvaluationOptions {
  /** The user whose profile `user.<attribute>` reads resolve against. */
  readonly user: OktaUser;
  /**
   * The user's complete group list, enabling the `isMemberOf*` functions.
   *
   * Omitted, those functions remain unevaluable (`group-membership-fn`). See
   * {@link RuleGroupContext} for why a partial list is worse than none at all.
   */
  readonly groups?: RuleGroupContext;
}

/**
 * Internal evaluation options: {@link RuleEvaluationOptions} plus an optional
 * observer that captures *why* a node could not be resolved.
 *
 * The observer receives reason codes only: never expression text, never
 * resolved values.
 */
interface EvaluationWalkOptions extends RuleEvaluationOptions {
  readonly onUnresolved?: (reason: RuleUnevaluableReason, functionName?: string) => void;
  /** Set when the walk passes a part Okta may stop on; see {@link ThrowRisk}. */
  readonly risk?: ThrowRisk;
}

/**
 * Whether one walk passed a part Okta may stop on: anything that gives up (see
 * {@link giveUp}), a `null` Okta does not document for a function or operator, or `!`
 * over `null`. The walk only visits nodes SpEL would evaluate, so a branch
 * short-circuited away never sets it. A stop matches no one, so a final `false` keeps
 * its verdict and `true` withholds (`may-throw`). ADR 0037.
 */
interface ThrowRisk {
  mayThrow: boolean;
  /** The code a `true` withholds under when a stop has a more exact one than `may-throw`. */
  reason?: RuleUnevaluableReason;
}

/** Record that the walk passed a part Okta may stop on, with its own code where it has one. */
function markMayThrow(options: EvaluationWalkOptions, reason?: RuleUnevaluableReason): void {
  if (!options.risk) return;
  options.risk.mayThrow = true;
  options.risk.reason ??= reason;
}

/** Internal grammar-walk options. Same observer contract as {@link EvaluationWalkOptions}. */
interface GrammarWalkOptions {
  readonly onUnsupported?: (reason: RuleUnevaluableReason, functionName?: string) => void;
  /**
   * Whether a {@link RuleGroupContext} will be available at evaluation time.
   *
   * The grammar gate answers "can this be resolved client-side at all", and for
   * the `isMemberOf*` functions that depends on whether the caller holds the
   * user's group list. The gate and the evaluation walk must agree, or an
   * expression would pass support and then fail to resolve.
   */
  readonly hasGroupContext?: boolean;
}

/**
 * Sentinel for "this sub-expression cannot be resolved client-side". Distinct
 * from `false` and from `null`; the three are never conflated.
 */
const UNRESOLVED: unique symbol = Symbol('unresolved');
type Unresolved = typeof UNRESOLVED;

/**
 * A value Okta's reference leaves open: one of `values`, as the readings considered give it
 * (a missing value read as `null` or as empty text, comma-separated text split one way or
 * another, a pattern matched in full or in part). A reading that stops is not a value: it
 * marks the walk's {@link ThrowRisk}. Each operation applies to every value and the results
 * collapse to one value where they agree; a decision that still differs withholds with
 * `reason`. ADR 0038.
 */
interface Readings {
  readonly kind: 'readings';
  /** Two or more distinct values. */
  readonly values: readonly ExprValue[];
  readonly reason: RuleUnevaluableReason;
}

/** Result of evaluating a node: a concrete value, a set of {@link Readings}, or {@link UNRESOLVED}. */
type EvalResult = ExprValue | Readings | Unresolved;

/** Whether the three-valued evaluator failed to resolve a node. */
function isUnresolved(result: EvalResult): result is Unresolved {
  return result === UNRESOLVED;
}

/** Whether a result is a set of {@link Readings}. */
function isReadings(result: EvalResult | Declined): result is Readings {
  return (
    typeof result === 'object' &&
    result !== null &&
    !Array.isArray(result) &&
    (result as { kind?: unknown }).kind === 'readings'
  );
}

/** A resolved result's values: its readings, or itself. */
function alternativesOf(result: ExprValue | Readings): readonly ExprValue[] {
  return isReadings(result) ? result.values : [result];
}

/** Whether two readings give the same value: scalars by `===`, lists item by item. */
function sameReading(a: ExprValue, b: ExprValue): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => item === b[i]);
  }
  return a === b;
}

/** Most distinct values one {@link Readings} carries before the walk gives up on it. */
const MAX_READINGS = 16;

/**
 * The value the readings give: one value where they agree, else {@link Readings}. Nested
 * readings flatten. Past {@link MAX_READINGS} it gives up with `reason`.
 */
function oneOf(
  results: readonly (ExprValue | Readings)[],
  reason: RuleUnevaluableReason,
  options: EvaluationWalkOptions,
): EvalResult {
  const values: ExprValue[] = [];
  let carried: RuleUnevaluableReason | undefined;
  for (const result of results) {
    if (isReadings(result)) carried ??= result.reason;
    for (const value of alternativesOf(result)) {
      if (!values.some((seen) => sameReading(seen, value))) values.push(value);
    }
  }
  if (values.length === 1) return values[0];
  if (values.length > MAX_READINGS) return giveUpOnOurGap(carried ?? reason, options);
  return { kind: 'readings', values, reason: carried ?? reason };
}

/**
 * Apply `fn` to resolved inputs, once per combination of their readings, and collapse the
 * answers. Unresolved anywhere is unresolved.
 */
function liftValues(
  inputs: readonly EvalResult[],
  fn: (values: readonly ExprValue[]) => EvalResult,
  options: EvaluationWalkOptions,
): EvalResult {
  let reason: RuleUnevaluableReason | undefined;
  let count = 1;
  for (const input of inputs) {
    if (isUnresolved(input)) return UNRESOLVED;
    if (!isReadings(input)) continue;
    reason ??= input.reason;
    count *= input.values.length;
    // Checked before any combination is built: twenty two-way inputs are a million.
    if (count > MAX_READINGS) return giveUpOnOurGap(reason, options);
  }
  if (reason === undefined) return fn(inputs as readonly ExprValue[]);
  let combinations: ExprValue[][] = [[]];
  for (const input of inputs as readonly (ExprValue | Readings)[]) {
    const choices = alternativesOf(input);
    combinations = combinations.flatMap((head) => choices.map((choice) => [...head, choice]));
  }
  const answers: (ExprValue | Readings)[] = [];
  for (const values of combinations) {
    const answer = fn(values);
    if (isUnresolved(answer)) return UNRESOLVED;
    answers.push(answer);
  }
  return oneOf(answers, reason, options);
}

// ---------------------------------------------------------------------------
// Allow-lists
// ---------------------------------------------------------------------------

/** Every word spelling of an operator symbol (`and`, `AND`, `And`, … for `&&`). */
const wordsFor = (symbol: string): string[] =>
  [...WORD_OPERATOR_SYMBOL].filter(([, means]) => means === symbol).map(([word]) => word);

/** Equality operators, including SpEL's `eq` word form in every spelling. */
const EQUALITY_OPERATORS = new Set(['==', '===', ...wordsFor('==')]);
/** Inequality operators, including Okta's `ne` word form. */
const INEQUALITY_OPERATORS = new Set(['!=', '!==', ...wordsFor('!=')]);
/** Ordering operators. Only applied when both operands are numbers or both are strings. */
const RELATIONAL_OPERATORS = new Set(
  ['<', '>', '<=', '>='].flatMap((symbol) => [symbol, ...wordsFor(symbol)]),
);
/** Boolean conjunction, including Okta's word forms. */
const AND_OPERATORS = new Set(['&&', ...wordsFor('&&')]);
/** Boolean disjunction, including Okta's word forms. */
const OR_OPERATORS = new Set(['||', ...wordsFor('||')]);
/**
 * String concatenation. Okta documents `+` for joining strings
 * (`user.firstName + " " + user.lastName`); it is applied only when both
 * operands are strings: numeric addition is not supported.
 */
const CONCAT_OPERATORS = new Set(['+']);
/** Okta's deprecated regex operator, in the one spelling its reference shows. */
const MATCHES_OPERATORS = new Set(['matches']);

/**
 * The boolean connectives, symbolic and word forms.
 *
 * Exported because a rule condition's clauses are exactly the leaves reached by
 * descending through these; `shared/rules/explainExpression` splits on this set
 * rather than restating it.
 */
export const RULE_CONNECTIVE_OPERATORS: ReadonlySet<string> = new Set([
  ...AND_OPERATORS,
  ...OR_OPERATORS,
]);

/**
 * The conjunctive connectives alone.
 *
 * A rule's independently-reportable requirements are the leaves reached by
 * descending through these and stopping at a disjunction, whose parts are
 * alternatives rather than requirements.
 */
export const RULE_CONJUNCTIVE_OPERATORS: ReadonlySet<string> = new Set([...AND_OPERATORS]);

/**
 * The disjunctive connectives alone.
 *
 * The parts either side are alternatives: only one has to hold. Explanation
 * surfaces use this to keep an OR group whole as a single requirement.
 */
export const RULE_DISJUNCTIVE_OPERATORS: ReadonlySet<string> = new Set([...OR_OPERATORS]);

/** JavaScript's strict equality, which jsep reads and SpEL does not have. The gate refuses it. */
const STRICT_EQUALITY_OPERATORS: ReadonlySet<string> = new Set(['===', '!==']);

/** Every binary operator this evaluator understands. Anything else is unevaluable. */
const SUPPORTED_BINARY_OPERATORS: ReadonlySet<string> = new Set([
  ...EQUALITY_OPERATORS,
  ...INEQUALITY_OPERATORS,
  ...RELATIONAL_OPERATORS,
  ...AND_OPERATORS,
  ...OR_OPERATORS,
  ...CONCAT_OPERATORS,
  ...MATCHES_OPERATORS,
]);

/**
 * A variadic function's argument shape: at least `minArgs` arguments and, when
 * `pairsFrom` is set, every argument from `pairsFrom` on must come in pairs
 * (`(key, value)` slots): a lone trailing key with no value is a malformed
 * call, not a zero-argument one.
 *
 * - `String.stringSwitch(input, defaultString, key1, value1, …)`:
 *   `minArgs: 2`, `pairsFrom: 2`.
 * - `String.join(separator, string1, string2, …)`: `minArgs: 2`, no pairing.
 * - `Arrays.flatten(value, …)`: `minArgs: 1`.
 */
interface VariadicArity {
  readonly minArgs: number;
  readonly pairsFrom?: number;
}

/** An allow-listed Okta EL function: its arity plus a TypeScript implementation. */
interface SupportedFunction {
  /**
   * Exact number of arguments, or a {@link VariadicArity} shape for a function
   * that takes a minimum and then any number more (in key/value pairs, where
   * the shape says so). Calls outside either shape are unevaluable (`fn-arity`).
   */
  arity: number | VariadicArity;
  /**
   * Implementation over resolved, non-null arguments (a `null` goes to
   * {@link nullReadings} first). Returns {@link UNRESOLVED} for argument types it cannot
   * handle; may mark the walk's stop or answer {@link Readings}.
   */
  evaluate: (args: readonly ExprValue[], options: EvaluationWalkOptions) => EvalResult | Declined;
}

/**
 * An implementation declining with a reason more precise than the
 * `operand-type` every other unhandled argument gets: an index past the end of
 * a list is not a type mismatch.
 */
interface Declined {
  readonly declined: RuleUnevaluableReason;
  /** Okta answers a value here and we cannot say which: no stop reading. */
  readonly ourGap?: true;
}

/** Whether an implementation's result is a {@link Declined}. */
function isDeclined(result: EvalResult | Declined): result is Declined {
  return typeof result === 'object' && result !== null && 'declined' in result;
}

/**
 * Item `position` of a list: the one rule `x[n]` and `Arrays.get(x, n)` share.
 *
 * Okta documents both forms (`{1, 2, 3}[0]`, `user.arrayProperty[0]`,
 * `Arrays.get({0, 1, 2}, 0)`) only for an index inside the list, counting from
 * 0. Past the end, or into a `null`, reads as `null` or a stop (both readings
 * fail an `==` with a value). A negative or fractional index declines. Indexing a
 * string is undocumented (SpEL would answer a character), so a non-list declines
 * as `operand-type`.
 */
function indexInto(
  target: ExprValue,
  position: number,
  options: EvaluationWalkOptions,
): EvalResult | Declined {
  if (!Number.isInteger(position)) return { declined: 'index-not-integer' };
  if (position < 0) return { declined: 'index-out-of-range' };
  if (target !== null && !Array.isArray(target)) return { declined: 'operand-type' };
  if (target === null || position >= target.length) {
    markMayThrow(options);
    return null;
  }
  return target[position];
}

/** Whether `argCount` satisfies a {@link SupportedFunction}'s `arity`. */
function arityMatches(fn: SupportedFunction, argCount: number): boolean {
  if (typeof fn.arity === 'number') return argCount === fn.arity;
  const { minArgs, pairsFrom } = fn.arity;
  if (argCount < minArgs) return false;
  return pairsFrom === undefined || (argCount - pairsFrom) % 2 === 0;
}

/** Whether an operand is a scalar rather than an array. */
function isScalar(value: ExprValue): value is ExprScalar {
  return !Array.isArray(value);
}

/** Narrow an operand to a string, or give up. Okta EL string functions are string-typed. */
function asString(value: ExprValue | undefined): string | Unresolved {
  return typeof value === 'string' ? value : UNRESOLVED;
}

/** Narrow an operand to an integer, or give up. Index and length arguments are integral. */
function asInteger(value: ExprValue | undefined): number | Unresolved {
  return typeof value === 'number' && Number.isInteger(value) ? value : UNRESOLVED;
}

/** Apply `fn` to two string operands, giving up unless both really are strings. */
function withTwoStrings(
  args: readonly ExprValue[],
  fn: (a: string, b: string) => EvalResult | Declined,
): EvalResult | Declined {
  const first = asString(args[0]);
  const second = asString(args[1]);
  if (isUnresolved(first) || isUnresolved(second)) return UNRESOLVED;
  return fn(first, second);
}

/** Apply `fn` to a single string operand, giving up unless it really is a string. */
function withOneString(args: readonly ExprValue[], fn: (a: string) => EvalResult): EvalResult {
  const first = asString(args[0]);
  return isUnresolved(first) ? UNRESOLVED : fn(first);
}

/**
 * Apply `fn` to the list in an `Arrays.*` list slot. Okta documents that
 * comma-separated text there is "converted into arrays", not how, so text answers
 * once per {@link csvListReadings} list, and the answers collapse where they agree.
 * Text that is not written in the call also marks a stop (`csv-list`, in `evaluateCall`).
 */
function withList(
  value: ExprValue | undefined,
  options: EvaluationWalkOptions,
  fn: (items: readonly ExprScalar[]) => EvalResult | Declined,
): EvalResult | Declined {
  if (Array.isArray(value)) return fn(value);
  if (typeof value !== 'string') return UNRESOLVED;
  const lists = csvListReadings(value);
  if (!lists) return { declined: 'csv-list', ourGap: true };
  const answers: (ExprValue | Readings)[] = [];
  for (const items of lists) {
    const answer = settle(fn(items), options);
    if (isUnresolved(answer)) return UNRESOLVED;
    answers.push(answer);
  }
  return oneOf(answers, 'csv-list', options);
}

/**
 * `Arrays.contains(array, value)`: strict membership, no coercion.
 *
 * Strict because the surrounding evaluator's equality is strict: a coercing
 * helper would answer `true` where `==` answers `false`.
 */
function evaluateArraysContains(
  args: readonly ExprValue[],
  options: EvaluationWalkOptions,
): EvalResult | Declined {
  const needle = args[1];
  // An array operand has no meaning as a *member* of another array here, and
  // Okta's rule surface does not nest them — so decline rather than compare by
  // reference, which would always be `false`.
  if (Array.isArray(needle) || needle === undefined) return UNRESOLVED;
  return withList(args[0], options, (items) => items.some((item) => item === needle));
}

/**
 * `Arrays.add(array, value)`: the list with the value appended, as Okta documents
 * (`Arrays.add(user.arrayAttribute, 40)` → `{10, 20, 30, 40}`). A list value
 * would nest, which the one-level operand model does not carry.
 */
function evaluateArraysAdd(
  args: readonly ExprValue[],
  options: EvaluationWalkOptions,
): EvalResult | Declined {
  const value = args[1];
  if (value === undefined || !isScalar(value)) return UNRESOLVED;
  return withList(args[0], options, (items) => [...items, value]);
}

/**
 * `Arrays.flatten(value, …)`: every value in order, a list's items in place, as Okta
 * documents (`Arrays.flatten(10, {20, 30}, 40)` → `{10, 20, 30, 40}`). Text is a
 * comma-separated list (`Arrays.flatten('10, 20, 30, 40')`), read every way
 * {@link csvListReadings} reads it.
 */
function evaluateArraysFlatten(
  args: readonly ExprValue[],
  options: EvaluationWalkOptions,
): EvalResult | Declined {
  let lists: (readonly ExprScalar[])[] = [[]];
  for (const arg of args) {
    let parts: readonly (readonly ExprScalar[])[];
    if (!isScalar(arg)) parts = [arg];
    else if (typeof arg === 'string') {
      const read = csvListReadings(arg);
      if (!read) return { declined: 'csv-list', ourGap: true };
      parts = read;
    } else parts = [[arg]];
    lists = lists.flatMap((head) => parts.map((part) => [...head, ...part]));
    if (lists.length > MAX_READINGS * MAX_READINGS) return { declined: 'csv-list', ourGap: true };
  }
  return oneOf(lists, 'csv-list', options);
}

/** `Arrays.get(array, position)`: see {@link indexInto}. */
function evaluateArraysGet(
  args: readonly ExprValue[],
  options: EvaluationWalkOptions,
): EvalResult | Declined {
  const position = args[1];
  if (typeof position !== 'number') return UNRESOLVED;
  return withList(args[0], options, (items) => indexInto(items, position, options));
}

/**
 * `String.join(separator, string1, string2, …)`: the strings in order, the
 * separator between each pair. Okta documents it as `(String separator,
 * String... strings)`, with `String.join(",", "This", "is", "a", "test")` →
 * `This,is,a,test`.
 *
 * At least one string is required (the arity is `minArgs: 2`): Okta does not
 * document a call with none, so none is never answered. Every argument, the
 * separator included, must really be a string.
 */
function evaluateJoin(args: readonly ExprValue[]): EvalResult {
  const separator = asString(args[0]);
  if (isUnresolved(separator)) return UNRESOLVED;
  const strings: string[] = [];
  for (const arg of args.slice(1)) {
    const value = asString(arg);
    if (isUnresolved(value)) return UNRESOLVED;
    strings.push(value);
  }
  return strings.join(separator);
}

/** `String.replace(str, target, replacement)`: every occurrence, target literal. */
function evaluateReplace(args: readonly ExprValue[]): EvalResult | Declined {
  const source = asString(args[0]);
  const target = asString(args[1]);
  const replacement = asString(args[2]);
  if (isUnresolved(source) || isUnresolved(target) || isUnresolved(replacement)) return UNRESOLVED;
  // An empty target would splice the replacement between every character, which
  // is not a substitution anyone writes a rule to mean.
  if (target === '') return { declined: 'empty-target', ourGap: true };
  // `split`/`join` rather than `replaceAll`: the repo's TypeScript lib target
  // predates it, and both are literal — no pattern is compiled either way.
  return source.split(target).join(replacement);
}

/** A regular-expression metacharacter, in a target or (`$`, `\`) a replacement. */
const REGEX_TARGET_META = /[\\^$.|?*+()[\]{}]/;
const REGEX_REPLACEMENT_META = /[$\\]/;

/**
 * `String.replaceFirst(str, target, replacement)`: the first occurrence. Read as Java's
 * regex `replaceFirst` or as a literal replacement, the two agree when neither the
 * target nor the replacement holds a metacharacter and the target is not empty; anything
 * else declines `replace-target`.
 */
function evaluateReplaceFirst(args: readonly ExprValue[]): EvalResult | Declined {
  const source = asString(args[0]);
  const target = asString(args[1]);
  const replacement = asString(args[2]);
  if (isUnresolved(source) || isUnresolved(target) || isUnresolved(replacement)) return UNRESOLVED;
  if (target === '' || REGEX_TARGET_META.test(target) || REGEX_REPLACEMENT_META.test(replacement)) {
    return { declined: 'replace-target', ourGap: true };
  }
  const at = source.indexOf(target);
  return at === -1 ? source : source.slice(0, at) + replacement + source.slice(at + target.length);
}

/**
 * `String.substring(str, startIndex, endIndex)`. Past the end, Java's `substring`
 * stops and Apache Commons Lang's clamps to the text, so the answer is the clamped
 * text with the stop marked. A negative index declines: Commons counts it from the end.
 */
function evaluateSubstring(args: readonly ExprValue[], options: EvaluationWalkOptions): EvalResult {
  const source = asString(args[0]);
  const start = asInteger(args[1]);
  const end = asInteger(args[2]);
  if (isUnresolved(source) || isUnresolved(start) || isUnresolved(end)) return UNRESOLVED;
  if (start < 0 || end < 0) return UNRESOLVED;
  if (end <= source.length && start <= end) return source.slice(start, end);
  markMayThrow(options);
  const clampedEnd = Math.min(end, source.length);
  return start > clampedEnd ? '' : source.slice(start, clampedEnd);
}

/**
 * `String.substringAfter` / `String.substringBefore`. A separator not found answers
 * a value (Apache Commons Lang: the text before, nothing after) or `null`, and Okta
 * does not say which: both readings flow on, with no stop marked.
 */
function substringAfter(
  source: string,
  separator: string,
  options: EvaluationWalkOptions,
): EvalResult {
  const at = source.indexOf(separator);
  return at === -1
    ? oneOf(['', null], 'separator-not-found', options)
    : source.slice(at + separator.length);
}

/** See {@link substringAfter}: same not-found readings, other side of the split. */
function substringBefore(
  source: string,
  separator: string,
  options: EvaluationWalkOptions,
): EvalResult {
  const at = source.indexOf(separator);
  return at === -1 ? oneOf([source, null], 'separator-not-found', options) : source.slice(0, at);
}

/**
 * `String.stringSwitch(input, defaultString, key1, value1, key2, value2, …)`.
 *
 * Matching is substring containment, not equality: `"Substrings"` contains
 * `"ring"`. Pairs are tried in the order supplied and the first key contained in
 * the input wins; no pair matching falls through to the required `defaultString`.
 * Every branch is pinned by Okta's own documented examples.
 */
function evaluateStringSwitch(args: readonly ExprValue[]): EvalResult {
  const input = asString(args[0]);
  const fallback = asString(args[1]);
  if (isUnresolved(input) || isUnresolved(fallback)) return UNRESOLVED;
  for (let i = 2; i + 1 < args.length; i += 2) {
    const key = asString(args[i]);
    const value = asString(args[i + 1]);
    if (isUnresolved(key) || isUnresolved(value)) return UNRESOLVED;
    if (input.includes(key)) return value;
  }
  return fallback;
}

/** A String predicate: `(subject, needle) => boolean`, both strings. */
function stringPredicate(test: (subject: string, needle: string) => boolean): SupportedFunction {
  return { arity: 2, evaluate: (a) => withTwoStrings(a, (s, n) => test(s, n)) };
}

/**
 * The Okta Expression Language functions this evaluator implements, keyed by
 * their fully-qualified name.
 *
 * A function is listed only when its Okta semantics are unambiguous for the
 * arguments it answers: an approximation produces a confidently wrong answer,
 * which is worse than reporting the expression unevaluable.
 *
 * Notable absences: `Time.*` and `Convert.*` (Okta rejects both inside a
 * group-rule condition), `Instant`/`DateTime` (the org's evaluation timezone is
 * not readable here), `Arrays.remove`/`Arrays.clear`, and `Groups.*` (Okta
 * documents them for group claims only).
 */
export const SUPPORTED_FUNCTIONS: ReadonlyMap<string, SupportedFunction> = new Map<
  string,
  SupportedFunction
>([
  ['String.toUpperCase', { arity: 1, evaluate: (a) => withOneString(a, (s) => s.toUpperCase()) }],
  ['String.toLowerCase', { arity: 1, evaluate: (a) => withOneString(a, (s) => s.toLowerCase()) }],
  ['String.len', { arity: 1, evaluate: (a) => withOneString(a, (s) => s.length) }],
  ['String.stringContains', stringPredicate((s, search) => s.includes(search))],
  ['String.startsWith', stringPredicate((s, prefix) => s.startsWith(prefix))],
  ['String.endsWith', stringPredicate((s, suffix) => s.endsWith(suffix))],
  ['String.append', { arity: 2, evaluate: (a) => withTwoStrings(a, (s, suffix) => s + suffix) }],
  ['String.join', { arity: { minArgs: 2 }, evaluate: (a) => evaluateJoin(a) }],
  [
    'String.removeSpaces',
    { arity: 1, evaluate: (a) => withOneString(a, (s) => s.replace(/ /g, '')) },
  ],
  ['String.replace', { arity: 3, evaluate: (a) => evaluateReplace(a) }],
  ['String.replaceFirst', { arity: 3, evaluate: (a) => evaluateReplaceFirst(a) }],
  ['String.substring', { arity: 3, evaluate: (a, o) => evaluateSubstring(a, o) }],
  [
    'String.stringSwitch',
    {
      arity: { minArgs: 2, pairsFrom: 2 },
      evaluate: (a) => evaluateStringSwitch(a),
    },
  ],
  [
    'String.substringAfter',
    { arity: 2, evaluate: (a, o) => withTwoStrings(a, (s, sep) => substringAfter(s, sep, o)) },
  ],
  [
    'String.substringBefore',
    { arity: 2, evaluate: (a, o) => withTwoStrings(a, (s, sep) => substringBefore(s, sep, o)) },
  ],
  ['Arrays.contains', { arity: 2, evaluate: (a, o) => evaluateArraysContains(a, o) }],
  // Okta documents `Arrays.size(NULL)` as 0 and `Arrays.isEmpty(NULL)` as true.
  [
    'Arrays.size',
    {
      arity: 1,
      evaluate: (a, o) => (a[0] === null ? 0 : withList(a[0], o, (items) => items.length)),
    },
  ],
  [
    'Arrays.isEmpty',
    {
      arity: 1,
      evaluate: (a, o) => (a[0] === null ? true : withList(a[0], o, (items) => items.length === 0)),
    },
  ],
  ['Arrays.get', { arity: 2, evaluate: (a, o) => evaluateArraysGet(a, o) }],
  [
    'Arrays.toCsvString',
    { arity: 1, evaluate: (a, o) => withList(a[0], o, (items) => items.join(',')) },
  ],
  ['Arrays.add', { arity: 2, evaluate: (a, o) => evaluateArraysAdd(a, o) }],
  ['Arrays.flatten', { arity: { minArgs: 1 }, evaluate: (a, o) => evaluateArraysFlatten(a, o) }],
]);

/**
 * The deprecated unprefixed functions Okta's Classic reference lists ("The following
 * Deprecated functions perform some of the same tasks"), each read as the function it
 * names.
 */
export const DEPRECATED_FUNCTION_ALIASES: ReadonlyMap<string, string> = new Map([
  ['toUpperCase', 'String.toUpperCase'],
  ['toLowerCase', 'String.toLowerCase'],
  ['substringBefore', 'String.substringBefore'],
  ['substringAfter', 'String.substringAfter'],
  ['substring', 'String.substring'],
]);

/**
 * Okta EL functions that ask whether the user is in some other group.
 *
 * Answered against a {@link RuleGroupContext} when the caller supplies one, and
 * reported as `group-membership-fn` unevaluable when it does not.
 * `isMemberOfGroupName` matches across all group sources, which is why the
 * context must be the user's complete membership set.
 *
 * `isMemberOfGroupNameRegex` never builds a `RegExp` from a tenant-authored
 * pattern: that would hand an untrusted author a catastrophic-backtracking
 * lever over the panel's only thread. It runs through `shared/rules/safeRegex`,
 * a linear-time engine with full-match (Java `matches()`) semantics, and
 * patterns or inputs past its caps are declined as `regex-unsupported-syntax` /
 * `regex-too-complex` rather than guessed.
 */
export const GROUP_MEMBERSHIP_FUNCTIONS: ReadonlySet<string> = new Set([
  'isMemberOfGroup',
  'isMemberOfGroupName',
  'isMemberOfAnyGroup',
  'isMemberOfAnyGroupName',
  'isMemberOfGroupNameStartsWith',
  'isMemberOfGroupNameContains',
  'isMemberOfGroupNameRegex',
]);

/**
 * One argument's answer against the user's whole group list: a definite
 * membership verdict, or the reason none could be produced.
 *
 * A decline is not a `false`. Only the id/name comparisons can always answer;
 * the bounded regex engine is entitled to have no opinion.
 */
type GroupArgumentVerdict =
  | { readonly kind: 'answer'; readonly matched: boolean }
  | { readonly kind: 'declined'; readonly reason: RuleUnevaluableReason };

/**
 * How one membership function reads its arguments against the group list.
 *
 * `variadic` distinguishes the `…Any…` forms, which Okta lets take any number of
 * groups, from the single-argument forms. Both require at least one argument, so
 * arity is checked as a minimum rather than an exact count.
 */
interface GroupMembershipFunction {
  /**
   * Whether the user is in a group matching one argument.
   *
   * Takes the whole list rather than one group so per-argument setup is paid
   * once: the regex variant compiles its pattern here, not per group name.
   */
  readonly matchesAny: (groups: RuleGroupContext, argument: string) => GroupArgumentVerdict;
  /** Whether Okta allows more than one group argument. */
  readonly variadic: boolean;
}

/** A verdict that is definitely known, either way. */
function groupAnswer(matched: boolean): GroupArgumentVerdict {
  return { kind: 'answer', matched };
}

/**
 * The six functions that compare an argument against a field of each group.
 *
 * Every one of them can always answer, because the comparison is a plain string
 * operation over a list documented to be complete.
 */
function byField(
  matches: (group: RuleGroupContextEntry, argument: string) => boolean,
): GroupMembershipFunction['matchesAny'] {
  return (groups, argument) => groupAnswer(groups.some((group) => matches(group, argument)));
}

/**
 * Map a `safeRegex` decline onto this module's vocabulary.
 *
 * The codes meaning "the engine does not implement this pattern" become
 * `regex-unsupported-syntax`; those meaning "the engine stopped rather than
 * spend unbounded work" become `regex-too-complex`. Both are reason
 * codes, safe to log; the pattern and the group names are not.
 */
function regexDeclineReason(reason: SafeRegexDeclineReason): RuleUnevaluableReason {
  return reason === 'unsupported-syntax' || reason === 'parse-error'
    ? 'regex-unsupported-syntax'
    : 'regex-too-complex';
}

/** The full-match and find programs for one pattern, or the engine's decline. */
type ScopedPrograms =
  | {
      readonly kind: 'compiled';
      readonly full: CompiledSafeRegex;
      /** The find program, or why it did not compile (its padding costs states). */
      readonly find: CompiledSafeRegex | RuleUnevaluableReason;
    }
  | { readonly kind: 'declined'; readonly reason: RuleUnevaluableReason };

/** Bound on {@link programCache}: patterns are at most 256 characters each. */
const PROGRAM_CACHE_LIMIT = 128;

/** Compiled programs by pattern, so a sweep over many users compiles each pattern once. */
const programCache = new Map<string, ScopedPrograms>();

/** Both programs for a tenant pattern, compiled once per pattern. */
function scopedPrograms(pattern: string): ScopedPrograms {
  const cached = programCache.get(pattern);
  if (cached) return cached;
  const full = compileSafeRegex(pattern);
  const find = compileSafeRegex(pattern, undefined, 'find');
  const programs: ScopedPrograms =
    full.kind === 'declined'
      ? { kind: 'declined', reason: regexDeclineReason(full.reason) }
      : {
          kind: 'compiled',
          full,
          find: find.kind === 'declined' ? regexDeclineReason(find.reason) : find,
        };
  if (programCache.size >= PROGRAM_CACHE_LIMIT) {
    const oldest = programCache.keys().next();
    if (!oldest.done) programCache.delete(oldest.value);
  }
  programCache.set(pattern, programs);
  return programs;
}

/** Whether any group name matches `program`, or why the engine could not say. */
function anyNameMatches(
  groups: RuleGroupContext,
  program: CompiledSafeRegex,
): GroupArgumentVerdict {
  let declined: RuleUnevaluableReason | undefined;
  for (const group of groups) {
    const result = matchCompiled(program, group.name);
    if (result.kind === 'declined') {
      declined ??= regexDeclineReason(result.reason);
      continue;
    }
    if (result.matched) return groupAnswer(true);
  }
  return declined === undefined ? groupAnswer(false) : { kind: 'declined', reason: declined };
}

/**
 * `isMemberOfGroupNameRegex`, run through the linear-time engine, each group name
 * matched in full (Java `matches()`). A pattern using syntax ADR 0002's first subset
 * declined (`{n,m}`, a leading `(?i)`) answers only where a match of any part agrees
 * (ADR 0038); otherwise it declines `regex-match-mode`.
 *
 * A per-name decline must not silently drop that group: any definite `true`
 * still answers `true`, but a `false` is only claimable when every name
 * evaluated. Otherwise the whole call declines.
 */
function matchesAnyByRegex(groups: RuleGroupContext, pattern: string): GroupArgumentVerdict {
  const programs = scopedPrograms(pattern);
  if (programs.kind === 'declined') return programs;
  const full = anyNameMatches(groups, programs.full);
  if (!programs.full.widened || full.kind === 'declined') return full;
  if (typeof programs.find === 'string') return { kind: 'declined', reason: programs.find };
  const find = anyNameMatches(groups, programs.find);
  if (find.kind === 'declined') return find;
  return full.matched === find.matched ? full : { kind: 'declined', reason: 'regex-match-mode' };
}

/**
 * Name matching is case-sensitive, mirroring Okta's own evaluation: two groups
 * differing only in case are two different groups, and lower-casing here would
 * report a membership the tenant does not have.
 */
const GROUP_MEMBERSHIP_IMPLEMENTATIONS: ReadonlyMap<string, GroupMembershipFunction> = new Map([
  ['isMemberOfGroup', { matchesAny: byField((g, a) => g.id === a), variadic: false }],
  ['isMemberOfAnyGroup', { matchesAny: byField((g, a) => g.id === a), variadic: true }],
  ['isMemberOfGroupName', { matchesAny: byField((g, a) => g.name === a), variadic: false }],
  ['isMemberOfAnyGroupName', { matchesAny: byField((g, a) => g.name === a), variadic: true }],
  [
    'isMemberOfGroupNameStartsWith',
    { matchesAny: byField((g, a) => g.name.startsWith(a)), variadic: false },
  ],
  [
    'isMemberOfGroupNameContains',
    { matchesAny: byField((g, a) => g.name.includes(a)), variadic: false },
  ],
  ['isMemberOfGroupNameRegex', { matchesAny: matchesAnyByRegex, variadic: false }],
]);

// ---------------------------------------------------------------------------
// AST narrowing helpers (jsep's Expression carries an index signature, so each
// node type is narrowed explicitly rather than by property access).
// ---------------------------------------------------------------------------

function isLiteral(node: jsep.Expression): node is jsep.Literal {
  return node.type === 'Literal';
}

function isIdentifier(node: jsep.Expression): node is jsep.Identifier {
  return node.type === 'Identifier';
}

function isMemberExpression(node: jsep.Expression): node is jsep.MemberExpression {
  return node.type === 'MemberExpression';
}

function isCallExpression(node: jsep.Expression): node is jsep.CallExpression {
  return node.type === 'CallExpression';
}

function isUnaryExpression(node: jsep.Expression): node is jsep.UnaryExpression {
  return node.type === 'UnaryExpression';
}

function isBinaryExpression(node: jsep.Expression): node is jsep.BinaryExpression {
  return node.type === 'BinaryExpression';
}

function isConditionalExpression(node: jsep.Expression): node is jsep.ConditionalExpression {
  return node.type === 'ConditionalExpression';
}

/**
 * Fully-qualified name of a call's callee: `String.startsWith`, or a bare
 * `isMemberOfGroup`. Returns `undefined` for any callee shape we do not model
 * (computed access, nested namespaces, a call returning a function, …).
 */
function calleeName(node: jsep.CallExpression): string | undefined {
  const callee = node.callee;
  if (isIdentifier(callee)) return callee.name;
  if (isMemberExpression(callee) && !callee.computed) {
    const { object, property } = callee;
    if (isIdentifier(object) && isIdentifier(property)) return `${object.name}.${property.name}`;
  }
  return undefined;
}

/**
 * Hard cap on {@link parseCache} entries. Sized for the whole org's distinct
 * rule conditions, not one group's: Ask, the rules tab and the user path all
 * feed the same memo, and an org with a few hundred rules would otherwise
 * thrash a smaller cap on every sweep. At most {@link MAX_EXPRESSION_LENGTH}
 * characters per key bounds the memo's worst case.
 */
const PARSE_CACHE_LIMIT = 1024;

/**
 * One memoised parse: the AST (or `undefined` for a parse failure) and the
 * grammar gate's verdict on it, filled in on first use per group-context mode.
 *
 * The verdict is a pure function of the AST and `hasGroupContext`: the
 * allow-list walk reads no other state, so caching it cannot change an answer.
 * It only stops {@link tryEvaluateRuleExpression} re-walking the same tree once
 * per member.
 */
interface ParseEntry {
  readonly ast: jsep.Expression | undefined;
  /** {@link canEvaluateAst} without a group context; `undefined` until asked. */
  supportedWithoutGroups?: boolean;
  /** {@link canEvaluateAst} with a group context; `undefined` until asked. */
  supportedWithGroups?: boolean;
}

/**
 * Bounded memo of parsed expressions, keyed by the raw expression text.
 *
 * Membership attribution evaluates the same handful of conditions once per
 * member, so the memo turns a 500-member group's 1,500 parses into 3.
 *
 * Bounded with least-recently-used eviction: a hit moves the entry to the back
 * of the `Map`'s insertion order. This is because expressions are untrusted tenant
 * data and the panel is long-lived, and because a sweep over more distinct
 * expressions than the cap must not evict the conditions in constant use.
 * Entries are inserted only after {@link parseEntry}'s empty/length gates, so
 * every key is at most {@link MAX_EXPRESSION_LENGTH} characters. Parse failures
 * are cached too (as an entry whose `ast` is `undefined`), or an ungrammatical
 * expression re-parses per member. Cached ASTs are shared across calls and
 * users, so every consumer treats them as strictly read-only. Nothing here is
 * ever logged: the keys are expression text, which can carry tenant PII.
 */
const parseCache = new Map<string, ParseEntry>();

/** Record a parse outcome, evicting the least recently used entry at the cap. */
function rememberParse(expression: string, ast: jsep.Expression | undefined): ParseEntry {
  if (parseCache.size >= PARSE_CACHE_LIMIT) {
    const oldest = parseCache.keys().next();
    if (!oldest.done) parseCache.delete(oldest.value);
  }
  const entry: ParseEntry = { ast };
  parseCache.set(expression, entry);
  return entry;
}

/**
 * The memo entry for an expression, parsing it on a miss; `undefined` only when
 * the expression is empty or oversized (neither is cached).
 */
function parseEntry(expression: string): ParseEntry | undefined {
  if (!expression || !expression.trim()) return undefined;
  if (expression.length > MAX_EXPRESSION_LENGTH) {
    log.debugLazy(() => [
      'Rule expression rejected',
      { reason: 'too-long', length: expression.length },
    ]);
    return undefined;
  }
  const cached = parseCache.get(expression);
  if (cached) {
    // Refresh recency: re-inserting moves the key to the back of the queue.
    parseCache.delete(expression);
    parseCache.set(expression, cached);
    return cached;
  }
  try {
    return rememberParse(expression, parseOktaExpression(expression.trim()));
  } catch {
    // Never log the expression itself: literals can carry tenant PII.
    log.debug('Rule expression rejected', { reason: 'parse-error' });
    return rememberParse(expression, undefined);
  }
}

/** Parse an expression, or `undefined` if it is empty, oversized, or ungrammatical. */
function parseExpression(expression: string): jsep.Expression | undefined {
  return parseEntry(expression)?.ast;
}

/**
 * {@link canEvaluateAst} for a memoised parse, walking the tree at most once per
 * group-context mode. No `onUnsupported` observer is involved: a caller that
 * wants the reason code walks the tree itself via {@link checkRuleNodeSupport}.
 *
 * @param entry - The memo entry; its verdict fields are filled in place.
 * @param ast - `entry.ast`, already narrowed to a successful parse.
 */
function entrySupported(
  entry: ParseEntry,
  ast: jsep.Expression,
  hasGroupContext: boolean,
): boolean {
  if (hasGroupContext) {
    return (entry.supportedWithGroups ??= canEvaluateAst(ast, { hasGroupContext: true }));
  }
  return (entry.supportedWithoutGroups ??= canEvaluateAst(ast, { hasGroupContext: false }));
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

/**
 * A value as `&&`, `||` or a ternary test reads it, propagating {@link UNRESOLVED}.
 * Only a boolean is a truth value. `null` reads as false with the stop marked. A
 * string, number or list gives up (`not-a-boolean`): SpEL converts some and stops on
 * others, and Okta documents neither, so no JavaScript truthiness is applied.
 * {@link Readings} decide only when every value reads the same way.
 */
function truthiness(result: EvalResult, options: EvaluationWalkOptions): boolean | Unresolved {
  if (isUnresolved(result)) return UNRESOLVED;
  if (isReadings(result)) {
    let decided: boolean | undefined;
    let split = false;
    for (const value of result.values) {
      const truth = truthiness(value, options);
      if (isUnresolved(truth)) return UNRESOLVED;
      if (decided === undefined) decided = truth;
      else if (decided !== truth) split = true;
    }
    return split || decided === undefined ? giveUpOnOurGap(result.reason, options) : decided;
  }
  if (result === null) {
    markMayThrow(options);
    return false;
  }
  return typeof result === 'boolean' ? result : giveUp('not-a-boolean', options);
}

/**
 * Give up on a node, attributing a reason to the walk's observer, and mark the stop: a
 * part this walk cannot answer is one Okta may stop on (a type it does not convert, an
 * index past the list, an undocumented call). Where Okta answers a value and the gap is
 * ours, use {@link giveUpOnOurGap}.
 *
 * Only a reason **code** is recorded: never the node, its text or its value.
 */
function giveUp(reason: RuleUnevaluableReason, options: EvaluationWalkOptions): Unresolved {
  markMayThrow(options);
  return giveUpOnOurGap(reason, options);
}

/** {@link giveUp} without marking a stop: Okta answers a value here, unread by us. */
function giveUpOnOurGap(reason: RuleUnevaluableReason, options: EvaluationWalkOptions): Unresolved {
  options.onUnresolved?.(reason);
  return UNRESOLVED;
}

/** {@link giveUp}, for the sites that also emit a debug line. */
function giveUpLogged(reason: RuleUnevaluableReason, options: EvaluationWalkOptions): Unresolved {
  log.debug('Rule expression not evaluable', { reason });
  return giveUp(reason, options);
}

/**
 * Top-level `OktaUser` fields a condition may name as `user.<name>`, which a group rule
 * cannot read that way.
 *
 * In Classic EL `user.<name>` is a profile attribute, and Okta documents that a group
 * rule cannot use `user.status` directly: it reads the account through
 * `user.getInternalProperty`. What Okta does with a stored `user.status` (reject it, or
 * read a profile attribute of that name) is undocumented, so every read of one of these
 * names withholds as `top-level-field` and marks the throw risk, even when the profile
 * carries an attribute of that name.
 *
 * Exported so the candidate search, the lints and the attribute picker treat these names
 * the way this walk does.
 */
export const USER_TOP_LEVEL_FIELDS: ReadonlySet<string> = new Set([
  'id',
  'status',
  'created',
  'activated',
  'statusChanged',
  'lastLogin',
  'lastUpdated',
  'passwordChanged',
]);

/**
 * Top-level `OktaUser` fields a rule may name that this evaluator **cannot** read.
 *
 * These exist on Okta's user object but not on the value reaching us: the zod
 * boundary strips `credentials` (credential material) and does not carry the
 * rest. Listed rather than left to fall through, because the fall-through
 * resolves to `null`: right for a profile attribute nobody filled in,
 * wrong here, where the org may hold a value we simply do not address.
 */
export const USER_FIELDS_NOT_FETCHED: ReadonlySet<string> = new Set([
  'credentials',
  'profile',
  'type',
  'transitioningToStatus',
  '_links',
  '_embedded',
]);

/**
 * Narrow one raw attribute value to an operand, or decline.
 *
 * A scalar resolves; an array resolves as an array, never a joined string; an
 * object resolves to nothing, because comparing `"[object Object]"` is a
 * confident answer about a value nobody has read.
 */
function asOperand(raw: unknown, options: EvaluationWalkOptions): EvalResult {
  // `undefined` alongside `null`: a draft that clears an attribute leaves the key
  // present holding `undefined`, and "the user will hold no value" is `null`.
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') return raw;
  if (Array.isArray(raw)) {
    const scalars: ExprScalar[] = [];
    for (const item of raw) {
      if (item === null) {
        scalars.push(null);
      } else if (
        typeof item === 'string' ||
        typeof item === 'number' ||
        typeof item === 'boolean'
      ) {
        scalars.push(item);
      } else {
        // A nested array or object inside a multi-valued attribute is a shape
        // this module does not model. Declining the whole array is right: a
        // partial one would answer `Arrays.size` and `Arrays.contains` about a
        // collection that is not the user's.
        return giveUp('attribute-shape', options);
      }
    }
    return scalars;
  }
  return giveUp('attribute-shape', options);
}

/**
 * Read `user.<attribute>` from the profile. Only the single-level `user.*` form is
 * modelled, dotted (`user.department`) or computed with a string-literal key
 * (`user["cost center"]`); `app.*`, `session.*`, a non-literal or nested computed
 * key, and any deeper path are unresolvable.
 *
 * An absent profile attribute *is* `null`: Okta reports a null
 * attribute by omitting it, and Okta EL is SpEL, where `null == 'x'` is `false`.
 * So absence resolves rather than declining.
 *
 * A top-level account name ({@link USER_TOP_LEVEL_FIELDS}) and a field we do not
 * carry ({@link USER_FIELDS_NOT_FETCHED}) withhold before the profile is read.
 */
function resolveMember(node: jsep.MemberExpression, options: EvaluationWalkOptions): EvalResult {
  const { object, property } = node;
  if (!isIdentifier(object) || object.name !== 'user') return giveUp('unsupported-node', options);

  // `user.<name>` is the dotted form; `user["<name>"]` is the computed form with
  // a string-literal key — same attribute, same resolution below. A computed key
  // that is not a string literal (`user[x]`), or nested computed access, is a
  // shape this module does not model.
  let attributeName: string;
  if (node.computed) {
    if (!isLiteral(property) || typeof property.value !== 'string') {
      return giveUp('unsupported-node', options);
    }
    attributeName = property.value;
  } else {
    if (!isIdentifier(property)) return giveUp('unsupported-node', options);
    attributeName = property.name;
  }

  // Ahead of the profile: whether Okta would read a profile attribute of this name
  // is undocumented. The grammar gate refuses both lists; this guards an ungated walk.
  if (USER_TOP_LEVEL_FIELDS.has(attributeName)) return giveUp('top-level-field', options);
  if (USER_FIELDS_NOT_FETCHED.has(attributeName)) return giveUp('field-not-fetched', options);
  const profile = options.user.profile as Record<string, unknown>;
  // `hasOwnProperty.call`, not `in`: a profile attribute is only what this user
  // actually carries, and `in` would find inherited `toString` and answer about
  // a function.
  if (Object.prototype.hasOwnProperty.call(profile, attributeName)) {
    return asOperand(profile[attributeName], options);
  }
  // Not on the profile, not a top-level field, and not one we know we are
  // missing: the org holds no value for this name.
  return null;
}

/** Three-valued conjunction: `false` wins over unresolved, unresolved wins over `true`. */
function evaluateAnd(
  left: EvalResult,
  right: EvalResult,
  options: EvaluationWalkOptions,
): EvalResult {
  const a = truthiness(left, options);
  const b = truthiness(right, options);
  if (a === false || b === false) return false;
  if (isUnresolved(a) || isUnresolved(b)) return UNRESOLVED;
  return true;
}

/** Three-valued disjunction: `true` wins over unresolved, unresolved wins over `false`. */
function evaluateOr(
  left: EvalResult,
  right: EvalResult,
  options: EvaluationWalkOptions,
): EvalResult {
  const a = truthiness(left, options);
  const b = truthiness(right, options);
  if (a === true || b === true) return true;
  if (isUnresolved(a) || isUnresolved(b)) return UNRESOLVED;
  return false;
}

/**
 * Ordering. Two numbers compare numerically; two strings compare by UTF-16
 * code-unit order (JS `<` on strings), which sorts `""` below every populated
 * value and uppercase before lowercase.
 *
 * A `null` side reads two ways: SpEL's comparator orders it below every value, or
 * Okta stops. Where the first reading answers `false` (`null > 3`, `3 < null`) both fail,
 * so it answers `false` with the stop marked; where it answers `true` (`null < 3`) it
 * gives up. Anything else (a boolean, a list, or a string against a number) gives up,
 * which marks a stop: SpEL refuses to order unlike types, and Okta documents none of
 * these.
 *
 * Okta's "Blank versus null attribute values" article states the blank rule
 * ("a blank string will always evaluate as 'less than' any other populated string
 * value") and its recommended guard is itself a string `>`; SpEL orders
 * `Comparable`s, which strings are.
 */
function evaluateRelational(
  operator: string,
  left: ExprValue,
  right: ExprValue,
  options: EvaluationWalkOptions,
): EvalResult {
  const symbol = operatorSymbol(operator);
  if (left === null || right === null) {
    // SpEL's `StandardTypeComparator`: null equals null and orders below anything else.
    const order = left === right ? 0 : left === null ? -1 : 1;
    const holds =
      symbol === '<'
        ? order < 0
        : symbol === '>'
          ? order > 0
          : symbol === '<='
            ? order <= 0
            : order >= 0;
    if (holds) return giveUp('null-ordering', options);
    markMayThrow(options);
    return false;
  }
  const bothNumbers = typeof left === 'number' && typeof right === 'number';
  const bothStrings = typeof left === 'string' && typeof right === 'string';
  if (!bothNumbers && !bothStrings) return giveUp('operand-type', options);
  switch (symbol) {
    case '<':
      return left < right;
    case '>':
      return left > right;
    case '<=':
      return left <= right;
    case '>=':
      return left >= right;
    default:
      return giveUp('unsupported-operator', options);
  }
}

/**
 * `+` over two resolved values. Two strings join. Text with a number or boolean joins
 * each way SpEL may render it ({@link textRenderings}), with no stop marked (Okta answers a
 * value). Text with `null` joins as `"null"` or as empty text, or stops. Anything else
 * gives up.
 */
function evaluateConcat(
  left: ExprValue,
  right: ExprValue,
  options: EvaluationWalkOptions,
): EvalResult {
  if (typeof left === 'string' && typeof right === 'string') return left + right;
  const textOnLeft = typeof left === 'string';
  const text = textOnLeft ? left : right;
  const other = textOnLeft ? right : left;
  if (typeof text !== 'string') return giveUp('concat-non-string', options);
  const join = (rendered: string): string => (textOnLeft ? text + rendered : rendered + text);
  if (other === null) {
    markMayThrow(options);
    return oneOf([join('null'), text], 'concat-non-string', options);
  }
  if (typeof other !== 'number' && typeof other !== 'boolean') {
    return giveUp('concat-non-string', options);
  }
  const renderings = textRenderings(other);
  if (!renderings) return giveUpOnOurGap('concat-non-string', options);
  return oneOf(renderings.map(join), 'concat-non-string', options);
}

/**
 * Okta's deprecated `matches` operator: text against a regular expression, run through
 * the linear-time engine. Whether it matches the whole text (Java `matches()`, as SpEL's
 * operator does) or a part is undocumented, so where the two differ the answer is both
 * ({@link Readings}, `regex-match-mode`). A `null` subject reads false, or a stop.
 */
function evaluateMatches(
  subject: ExprValue,
  pattern: ExprValue,
  options: EvaluationWalkOptions,
): EvalResult {
  if (typeof pattern !== 'string') return giveUp('operand-type', options);
  if (subject === null) {
    markMayThrow(options);
    return false;
  }
  if (typeof subject !== 'string') return giveUp('operand-type', options);
  const programs = scopedPrograms(pattern);
  if (programs.kind === 'declined') return giveUpLogged(programs.reason, options);
  if (typeof programs.find === 'string') return giveUpLogged(programs.find, options);
  const full = matchCompiled(programs.full, subject);
  const part = matchCompiled(programs.find, subject);
  if (full.kind === 'declined') return giveUpLogged(regexDeclineReason(full.reason), options);
  if (part.kind === 'declined') return giveUpLogged(regexDeclineReason(part.reason), options);
  return oneOf([full.matched, part.matched], 'regex-match-mode', options);
}

/** A comparison, `+` or `matches` over two resolved values (never a connective). */
function applyBinary(
  operator: string,
  left: ExprValue,
  right: ExprValue,
  options: EvaluationWalkOptions,
): EvalResult {
  if (CONCAT_OPERATORS.has(operator)) return evaluateConcat(left, right, options);
  if (MATCHES_OPERATORS.has(operator)) return evaluateMatches(left, right, options);

  // `===` on two arrays is reference equality, which is `false` for every pair this
  // module can construct — a confident "these differ" about values that may well be
  // identical. `Arrays.*` is how a collection is compared; `==` is not. SpEL's `==`
  // and `!=` compare any two values without stopping, so there the gap is ours; an
  // ordering of a list may stop.
  if (Array.isArray(left) || Array.isArray(right)) {
    const equality = EQUALITY_OPERATORS.has(operator) || INEQUALITY_OPERATORS.has(operator);
    return equality ? giveUpOnOurGap('list-equality', options) : giveUp('operand-type', options);
  }

  // Strict, type-sensitive equality. Okta does not document case for == (corpus key
  // `case-sensitivity`); the preview reads it as exact.
  if (EQUALITY_OPERATORS.has(operator)) return left === right;
  if (INEQUALITY_OPERATORS.has(operator)) return left !== right;
  if (RELATIONAL_OPERATORS.has(operator)) {
    return evaluateRelational(operator, left, right, options);
  }
  return giveUpLogged('unsupported-operator', options);
}

function evaluateBinary(node: jsep.BinaryExpression, options: EvaluationWalkOptions): EvalResult {
  const { operator } = node;
  const left = evaluateNode(node.left, options);
  const isAnd = AND_OPERATORS.has(operator);
  if (isAnd || OR_OPERATORS.has(operator)) {
    // SpEL reads left to right and stops once the left side decides, so a right
    // side that would throw is never reached then.
    const decided = truthiness(left, options);
    if (decided === !isAnd) return decided;
    const right = evaluateNode(node.right, options);
    return isAnd ? evaluateAnd(left, right, options) : evaluateOr(left, right, options);
  }
  const right = evaluateNode(node.right, options);
  return liftValues(
    [left, right],
    ([a, b]) => applyBinary(operator, a ?? null, b ?? null, options),
    options,
  );
}

/**
 * Answer one `isMemberOf*` call against the supplied group list.
 *
 * Returns {@link UNRESOLVED} only for genuinely unknowable reasons: no group
 * list, bad arity, a non-string argument, a declined tenant pattern. Otherwise
 * the answer is definite in both directions, which is sound only because
 * {@link RuleGroupContext} is the user's complete membership set.
 *
 * A variadic `…Any…` call's arguments are an eager OR: one match answers `true`
 * even if another declined; only an all-false pass with no decline answers
 * `false`.
 */
function evaluateGroupMembershipCall(
  node: jsep.CallExpression,
  name: string,
  options: EvaluationWalkOptions,
): EvalResult {
  const { groups } = options;
  const fn = GROUP_MEMBERSHIP_IMPLEMENTATIONS.get(name);
  if (!groups || !fn) {
    // Our gap: without the user's group list Okta still answers.
    log.debug('Rule expression not evaluable', { reason: 'group-membership-fn' });
    return giveUpOnOurGap('group-membership-fn', options);
  }

  const wrongArity = fn.variadic ? node.arguments.length < 1 : node.arguments.length !== 1;
  if (wrongArity) return giveUpLogged('fn-arity', options);

  const args = evaluateArguments(node, options);
  if (args === UNRESOLVED) return UNRESOLVED;
  return liftValues(args, (values) => answerMembership(fn, groups, values, options), options);
}

/** {@link evaluateGroupMembershipCall} for one reading of its arguments. */
function answerMembership(
  fn: GroupMembershipFunction,
  groups: RuleGroupContext,
  values: readonly ExprValue[],
  options: EvaluationWalkOptions,
): EvalResult {
  const targets: string[] = [];
  for (const value of values) {
    // Okta names every group by a string literal; anything else (`null` included)
    // is undocumented and may stop the rule.
    if (typeof value !== 'string') return giveUp('operand-type', options);
    targets.push(value);
  }

  let declined: RuleUnevaluableReason | undefined;
  for (const target of targets) {
    const verdict = fn.matchesAny(groups, target);
    if (verdict.kind === 'declined') {
      declined ??= verdict.reason;
      continue;
    }
    if (verdict.matched) return true;
  }
  return declined === undefined ? false : giveUpLogged(declined, options);
}

/**
 * Every argument of a call, in order, or {@link UNRESOLVED} once all are walked. SpEL
 * evaluates every argument before the call, so each is walked even after one fails:
 * a later one may throw or mark the throw risk.
 */
function evaluateArguments(
  node: jsep.CallExpression,
  options: EvaluationWalkOptions,
): (ExprValue | Readings)[] | Unresolved {
  const args: (ExprValue | Readings)[] = [];
  let unresolved = false;
  for (const argument of node.arguments) {
    const value = evaluateNode(argument, options);
    // The argument's own walk has already attributed a reason.
    if (isUnresolved(value)) unresolved = true;
    else args.push(value);
  }
  return unresolved ? UNRESOLVED : args;
}

/** An implementation's answer as a walk result: a decline gives up, a bare UNRESOLVED too. */
function settle(result: EvalResult | Declined, options: EvaluationWalkOptions): EvalResult {
  if (isDeclined(result)) {
    return result.ourGap
      ? giveUpOnOurGap(result.declined, options)
      : giveUp(result.declined, options);
  }
  // A bare UNRESOLVED is an argument type the implementation does not take
  // (`String.startsWith` on a number) or a range it refuses.
  return isUnresolved(result) ? giveUp('operand-type', options) : result;
}

/** The String predicates, which a `null` may also read as `false`. */
const STRING_PREDICATES: ReadonlySet<string> = new Set([
  'String.stringContains',
  'String.startsWith',
  'String.endsWith',
]);

/** The functions that render a `null` they join: Java's `String.join` writes `"null"`. */
const NULL_RENDERING_FUNCTIONS: ReadonlySet<string> = new Set(['String.append', 'String.join']);

/**
 * A function given a `null` Okta does not document (the stop is already marked). Its
 * answer is every reading considered (the corpus's `Reading` names): it returns `null`; it
 * reads the missing value as empty text; a predicate answers `false`; `append` and `join`
 * render `"null"`; a `null` outside the subject is ignored ({@link ignoredNullReadings}).
 * `Arrays.contains` over a missing list reads `false` or `null`, and `Arrays.get` and
 * `Arrays.toCsvString` read `null` (or empty text). `Arrays.add` and `Arrays.flatten` give
 * up. No other function renders `null` as the text `null`: SpEL passes a `null` argument
 * through, and only concatenation turns it into text.
 */
function nullReadings(
  name: string,
  fn: SupportedFunction,
  args: readonly ExprValue[],
  options: EvaluationWalkOptions,
): EvalResult {
  const reason: RuleUnevaluableReason = 'may-throw';
  const substituted = (text: string): EvalResult =>
    settle(
      fn.evaluate(
        args.map((arg) => (arg === null ? text : arg)),
        options,
      ),
      options,
    );
  switch (name) {
    case 'Arrays.contains': {
      if (args[0] === null) return oneOf([false, null], reason, options);
      const answer = settle(fn.evaluate(args, options), options);
      return isUnresolved(answer) ? answer : oneOf([answer, null], reason, options);
    }
    case 'Arrays.get':
      return args[1] === null ? giveUp(reason, options) : null;
    case 'Arrays.toCsvString':
      return oneOf([null, ''], reason, options);
    case 'Arrays.add':
    case 'Arrays.flatten':
      return giveUp(reason, options);
    default: {
      const readings: (ExprValue | Readings)[] = [null, ...ignoredNullReadings(name, args)];
      const texts = NULL_RENDERING_FUNCTIONS.has(name) ? ['', 'null'] : [''];
      for (const text of texts) {
        const answer = substituted(text);
        if (isUnresolved(answer)) return answer;
        readings.push(answer);
      }
      if (STRING_PREDICATES.has(name)) readings.push(false);
      // The missing value is what splits these, whatever a nested reading carried.
      const answer = oneOf(readings, reason, options);
      return isReadings(answer) ? { ...answer, reason } : answer;
    }
  }
}

/**
 * The answer where a function ignores a `null` it is not reading as its subject, as Apache
 * Commons Lang's helpers do: `replace` and `replaceFirst` return the text unchanged,
 * `substringBefore` the text and `substringAfter` empty text for a `null` separator,
 * `stringSwitch` skips a pair whose key is `null`, and `join` skips a `null` item. Empty
 * when the subject itself is `null` or no such reading applies.
 */
function ignoredNullReadings(name: string, args: readonly ExprValue[]): ExprValue[] {
  const [subject] = args;
  switch (name) {
    case 'String.replace':
    case 'String.replaceFirst':
      return typeof subject === 'string' && (args[1] === null || args[2] === null) ? [subject] : [];
    case 'String.substringBefore':
      return typeof subject === 'string' && args[1] === null ? [subject] : [];
    case 'String.substringAfter':
      return typeof subject === 'string' && args[1] === null ? [''] : [];
    case 'String.stringSwitch':
      return typeof subject === 'string' ? switchSkippingNullKeys(subject, args) : [];
    case 'String.join': {
      const separator = subject ?? '';
      const items = args.slice(1).filter((item) => item !== null);
      const strings = items.filter((item): item is string => typeof item === 'string');
      return typeof separator === 'string' && strings.length === items.length
        ? [strings.join(separator)]
        : [];
    }
    default:
      return [];
  }
}

/** `stringSwitch` with every pair whose key is `null` skipped; a `null` value or default is returned as `null`. */
function switchSkippingNullKeys(input: string, args: readonly ExprValue[]): ExprValue[] {
  for (let i = 2; i + 1 < args.length; i += 2) {
    const key = args[i];
    const value = args[i + 1];
    if (key === null) continue;
    if (typeof key !== 'string' || (value !== null && typeof value !== 'string')) return [];
    if (input.includes(key)) return [value];
  }
  const fallback = args[1];
  return fallback === null || typeof fallback === 'string' ? [fallback] : [];
}

/**
 * Functions Okta documents for a `null` argument (`Arrays.size(NULL)` is `0`,
 * `Arrays.isEmpty(NULL)` is `true`), so a `null` there cannot throw. Every other
 * function's null behaviour is undocumented.
 */
const NULL_DOCUMENTED_FUNCTIONS: ReadonlySet<string> = new Set(['Arrays.size', 'Arrays.isEmpty']);

/** The account statuses Okta documents `user.getInternalProperty("status")` as returning. */
const INTERNAL_STATUS_VALUES: ReadonlySet<string> = new Set([
  'STAGED',
  'PROVISIONED',
  'ACTIVE',
  'RECOVERY',
  'PASSWORD_EXPIRED',
  'LOCKED_OUT',
  'SUSPENDED',
]);

/** The callee name of Okta's account-field accessor, as {@link calleeName} reads it. */
const INTERNAL_PROPERTY_CALLEE = 'user.getInternalProperty';

/**
 * The internal properties Okta documents for `user.getInternalProperty`, all of which
 * this evaluator reads. Any other name withholds the whole rule (`internal-property`).
 */
export const EVALUATED_INTERNAL_PROPERTIES: ReadonlySet<string> = new Set(['status', 'id']);

/** The property a `user.getInternalProperty(…)` call names, if it is one string literal. */
function internalPropertyName(node: jsep.CallExpression): string | undefined {
  const [argument] = node.arguments;
  return node.arguments.length === 1 && argument && isLiteral(argument)
    ? typeof argument.value === 'string'
      ? argument.value
      : undefined
    : undefined;
}

/**
 * `user.getInternalProperty("status")` and `("id")`: the account's status and id, as
 * Okta documents. A status outside {@link INTERNAL_STATUS_VALUES} ("DEPROVISIONED isn't
 * supported for this function") gives up; a field the response did not carry is our gap.
 */
function evaluateInternalProperty(
  node: jsep.CallExpression,
  options: EvaluationWalkOptions,
): EvalResult {
  if (node.arguments.length !== 1) return giveUp('fn-arity', options);
  const property = internalPropertyName(node);
  if (property === undefined || !EVALUATED_INTERNAL_PROPERTIES.has(property)) {
    return giveUp('internal-property', options);
  }
  const raw = (options.user as unknown as Record<string, unknown>)[property];
  if (raw === undefined) return giveUpOnOurGap('field-not-fetched', options);
  if (typeof raw !== 'string') return giveUp('internal-property', options);
  if (property === 'status' && !INTERNAL_STATUS_VALUES.has(raw)) {
    return giveUp('internal-property', options);
  }
  return raw;
}

/** The argument positions of an `Arrays.*` call that take a list: every one for `flatten`. */
function listSlotsOf(name: string, argCount: number): number[] {
  if (name === 'Arrays.flatten') return Array.from({ length: argCount }, (_, i) => i);
  return name.startsWith('Arrays.') ? [0] : [];
}

/** Whether a node is a string literal written in the expression. */
function isStringLiteral(node: jsep.Expression | undefined): boolean {
  return node !== undefined && isLiteral(node) && typeof node.value === 'string';
}

/** A call's function name, a deprecated alias read as the function it names. */
function resolvedCalleeName(node: jsep.CallExpression): string | undefined {
  const name = calleeName(node);
  return name === undefined ? undefined : (DEPRECATED_FUNCTION_ALIASES.get(name) ?? name);
}

function evaluateCall(node: jsep.CallExpression, options: EvaluationWalkOptions): EvalResult {
  const name = resolvedCalleeName(node);
  if (name === INTERNAL_PROPERTY_CALLEE) return evaluateInternalProperty(node, options);
  const fn = name ? SUPPORTED_FUNCTIONS.get(name) : undefined;
  if (!name || !fn) {
    if (name && GROUP_MEMBERSHIP_FUNCTIONS.has(name)) {
      return evaluateGroupMembershipCall(node, name, options);
    }
    log.debug('Rule expression not evaluable', { reason: 'unknown-fn' });
    markMayThrow(options);
    options.onUnresolved?.('unknown-fn', calleeName(node));
    return UNRESOLVED;
  }
  if (!arityMatches(fn, node.arguments.length)) {
    return giveUpLogged('fn-arity', options);
  }

  const args = evaluateArguments(node, options);
  if (args === UNRESOLVED) return UNRESOLVED;
  const computedListSlots = listSlotsOf(name, node.arguments.length).filter(
    (slot) => !isStringLiteral(node.arguments[slot]),
  );
  return liftValues(
    args,
    (values) => {
      // Okta's CSV note covers text written in the call. Computed text (an attribute)
      // may not be converted, and then the rule stops.
      if (computedListSlots.some((slot) => typeof values[slot] === 'string')) {
        markMayThrow(options, 'csv-list');
      }
      // Okta documents no other function's answer for `null`: it may stop on it.
      if (!NULL_DOCUMENTED_FUNCTIONS.has(name) && values.includes(null)) {
        markMayThrow(options);
        return nullReadings(name, fn, values, options);
      }
      return settle(fn.evaluate(values, options), options);
    },
    options,
  );
}

/**
 * Whether two resolved values are the *same* value, under the same equality
 * discipline {@link evaluateBinary} applies to `==`.
 *
 * Strict and scalar-only: `===` on two arrays is reference equality, a confident
 * "these differ" about collections that may be identical, so two array branches
 * are never the same value.
 */
function isSameValue(left: ExprValue | Readings, right: ExprValue | Readings): boolean {
  if (isReadings(left) || isReadings(right)) return false;
  if (Array.isArray(left) || Array.isArray(right)) return false;
  return left === right;
}

/**
 * Three-valued conditional (`test ? consequent : alternate`).
 *
 * The test goes through the module's one {@link truthiness} discipline, so a
 * resolved test selects its branch and that branch's {@link UNRESOLVED}
 * propagates.
 *
 * An unresolved test does not automatically poison the conditional: both branches
 * are evaluated, and if they resolve to the same value the structure has already
 * determined the answer. Anything else stays unresolved.
 */
function evaluateConditional(
  node: jsep.ConditionalExpression,
  options: EvaluationWalkOptions,
): EvalResult {
  const test = truthiness(evaluateNode(node.test, options), options);
  if (!isUnresolved(test)) {
    return evaluateNode(test ? node.consequent : node.alternate, options);
  }
  const consequent = evaluateNode(node.consequent, options);
  const alternate = evaluateNode(node.alternate, options);
  if (isUnresolved(consequent) || isUnresolved(alternate)) return UNRESOLVED;
  return isSameValue(consequent, alternate) ? consequent : UNRESOLVED;
}

/**
 * A brace list literal (`{"a", "b"}`) as an array operand.
 *
 * Each element must resolve to a scalar: an operand is one level deep
 * ({@link ExprValue}), so an element that resolves to an array (a
 * multi-valued attribute inside the braces) declines rather than being
 * flattened, which Okta does not document for a literal. An unresolved element
 * poisons the list. The grammar gate has already refused holes, nested list
 * literals and square brackets.
 */
function evaluateBraceList(node: jsep.ArrayExpression, options: EvaluationWalkOptions): EvalResult {
  const elements: EvalResult[] = [];
  for (const element of node.elements) {
    if (!element) return giveUp('unsupported-node', options);
    elements.push(evaluateNode(element, options));
  }
  return liftValues(
    elements,
    (values) => (values.every(isScalar) ? values : giveUp('operand-type', options)),
    options,
  );
}

/**
 * The position of an index read (`x[0]`, `x[-1]`, `x[1.5]`), or `undefined` when
 * the member is not one.
 *
 * An index read is a computed member whose key is a number literal (a minus
 * over one included) and whose object is not a bare identifier: `user[0]` stays
 * a member of `user`, which no rule reads by position. A non-literal key
 * (`x[user.n]`) is not modelled.
 */
function indexPositionOf(node: jsep.MemberExpression): number | undefined {
  if (!node.computed || node.optional === true || isIdentifier(node.object)) return undefined;
  const { property } = node;
  if (isLiteral(property)) return typeof property.value === 'number' ? property.value : undefined;
  if (isUnaryExpression(property) && property.operator === '-' && isLiteral(property.argument)) {
    const magnitude = property.argument.value;
    return typeof magnitude === 'number' ? -magnitude : undefined;
  }
  return undefined;
}

/** `x[n]`: item `n` of the list `x` resolves to (see {@link indexInto}). */
function evaluateIndex(
  node: jsep.MemberExpression,
  position: number,
  options: EvaluationWalkOptions,
): EvalResult {
  const target = evaluateNode(node.object, options);
  return liftValues(
    [target],
    ([value]) => settle(indexInto(value ?? null, position, options), options),
    options,
  );
}

/**
 * Okta's Elvis operator, `value ?: fallback`: Okta documents it as "a default
 * value if an expression evaluates to null or an empty string", so `null`
 * and `""` both select the fallback, and any other resolved value (`false`,
 * `0`, a list) is the answer itself. Each of a value's {@link Readings} selects
 * on its own.
 *
 * An unresolved value poisons the answer: whether it would have been `null` is
 * exactly what is unknown. The fallback is walked when it is selected, and for its
 * throw risk alone when the value is unresolved.
 */
function evaluateElvis(node: ElvisExpression, options: EvaluationWalkOptions): EvalResult {
  const value = evaluateNode(node.left, options);
  if (isUnresolved(value)) {
    // The fallback may be walked, so its stops count.
    evaluateNode(node.right, options);
    return UNRESOLVED;
  }
  let fallback: EvalResult | undefined;
  return liftValues(
    [value],
    ([v]) =>
      v === null || v === '' || v === undefined
        ? (fallback ??= evaluateNode(node.right, options))
        : v,
    options,
  );
}

/** `!` over one resolved value: see {@link evaluateNode}. */
function negate(argument: ExprValue, options: EvaluationWalkOptions): EvalResult {
  if (argument === null) {
    markMayThrow(options);
    return false;
  }
  if (typeof argument !== 'boolean') return giveUp('negation-operand-type', options);
  return !argument;
}

/** Walk one AST node against the allow-list. Never throws for unsupported input. */
function evaluateNode(node: jsep.Expression, options: EvaluationWalkOptions): EvalResult {
  if (isLiteral(node)) {
    const { value } = node;
    if (value === null) return null;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return value;
    }
    return giveUp('unsupported-node', options); // e.g. a regular-expression literal
  }
  if (isMemberExpression(node)) {
    const position = indexPositionOf(node);
    return position === undefined
      ? resolveMember(node, options)
      : evaluateIndex(node, position, options);
  }
  if (isCallExpression(node)) return evaluateCall(node, options);
  if (isBinaryExpression(node)) return evaluateBinary(node, options);
  if (isConditionalExpression(node)) return evaluateConditional(node, options);
  if (isElvisExpression(node)) return evaluateElvis(node, options);
  if (isBraceList(node)) return evaluateBraceList(node, options);
  if (isUnaryExpression(node)) {
    if (node.operator === '-') {
      // Unary minus on a numeric literal only — `-1`, `-0.5`. `-user.x`,
      // `-(expr)` and `-"a"` are not group-rule conditions Okta's own syntax
      // produces, so they stay unevaluable under the same reason a foreign
      // binary operator gets rather than the generic `unsupported-node`.
      const { argument } = node;
      if (isLiteral(argument) && typeof argument.value === 'number') {
        return -argument.value;
      }
      return giveUp('unsupported-operator', options);
    }
    if (!NEGATION_OPERATORS.has(node.operator)) return giveUp('unsupported-node', options);
    // `!` negates a boolean. Over `null` it reads as false with the stop marked: Okta
    // was seen not to match `!user.x` standing alone (ADR 0004 §4), which rules out
    // `true`. A string, number or list converts or stops, and Okta does not say which.
    // An operand that already failed to resolve keeps the reason it was given.
    const argument = evaluateNode(node.argument, options);
    return liftValues([argument], ([value]) => negate(value ?? null, options), options);
  }
  // Identifier, Compound, a square-bracket ArrayExpression, ThisExpression,
  // SequenceExpression — none are meaningful group-rule conditions.
  return giveUpLogged('unsupported-node', options);
}

/** One finished walk: a value (possibly {@link UNRESOLVED}) and whether it passed a stop. */
interface WalkOutcome {
  readonly result: EvalResult;
  readonly mayThrow: boolean;
  /** The code a `true` withholds under when {@link mayThrow} is set. */
  readonly stopReason: RuleUnevaluableReason;
  readonly reasonCode: RuleUnevaluableReason | undefined;
  /** The function {@link reasonCode} names, when it is `unknown-fn` and the callee has a name. */
  readonly functionName?: string;
}

/** `{ functionName }` when there is one, else nothing, so a result never carries `undefined`. */
function namedFunction(functionName: string | undefined): { functionName?: string } {
  return functionName === undefined ? {} : { functionName };
}

/**
 * Walk an already-parsed AST, never throwing. Takes the AST rather than the text so a
 * caller that also needs the {@link canEvaluateAst} gate can parse once and share the
 * tree. Read-only: the node may come from {@link parseCache}.
 */
function walkAst(ast: jsep.Expression, options: RuleEvaluationOptions): WalkOutcome {
  const risk: ThrowRisk = { mayThrow: false };
  let reasonCode: RuleUnevaluableReason | undefined;
  let functionName: string | undefined;
  const walkOptions: EvaluationWalkOptions = {
    ...options,
    risk,
    onUnresolved: (reason, name) => {
      if (reasonCode !== undefined) return;
      reasonCode = reason;
      functionName = name;
    },
  };
  try {
    const result = evaluateNode(ast, walkOptions);
    return {
      result,
      mayThrow: risk.mayThrow,
      stopReason: risk.reason ?? 'may-throw',
      reasonCode,
      ...namedFunction(functionName),
    };
  } catch {
    // Defensive: a pathologically nested expression can exhaust the stack.
    log.debug('Rule expression not evaluable', { reason: 'walk-failed' });
    return {
      result: UNRESOLVED,
      mayThrow: false,
      stopReason: 'may-throw',
      reasonCode: 'walk-failed',
    };
  }
}

/**
 * Whether a resolved result fails as a condition under every reading: each value is
 * `false` or `null`. A `null` condition reads as false or as a stop, and neither matches.
 */
function failsEveryReading(result: ExprValue | Readings): boolean {
  return alternativesOf(result).every((value) => value === false || value === null);
}

/**
 * A whole condition's verdict from its walk. With a stop marked, `false` keeps its
 * verdict (a stop matches no one too) and `true` withholds as `may-throw`. A missing value
 * standing as the condition fails, and {@link Readings} that do not all fail withhold with
 * their reason.
 */
function verdictOf(walk: WalkOutcome): RuleMatchResult {
  const { result, mayThrow, stopReason, reasonCode } = walk;
  if (isUnresolved(result)) {
    return {
      outcome: 'unevaluable',
      reasonCode: reasonCode ?? 'operand-type',
      ...namedFunction(walk.functionName),
    };
  }
  if (failsEveryReading(result)) return { outcome: 'no-match' };
  if (isReadings(result)) return { outcome: 'unevaluable', reasonCode: result.reason };
  if (typeof result !== 'boolean') return { outcome: 'unevaluable', reasonCode: 'not-a-boolean' };
  return mayThrow ? { outcome: 'unevaluable', reasonCode: stopReason } : { outcome: 'match' };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Whether a rule expression matched a user, or whether that could not be
 * determined client-side.
 *
 * - `match`: the user satisfies the condition.
 * - `no-match`: the expression was fully understood and the user does **not**
 *   satisfy it.
 * - `unevaluable`: the expression is outside the supported subset; nothing at
 *   all is implied about the user.
 */
export type RuleMatchOutcome = 'match' | 'no-match' | 'unevaluable';

/**
 * Evaluate a group-rule condition against a user, distinguishing "does not
 * match" from "cannot tell".
 *
 * This is the API callers that act on the answer (e.g. membership attribution)
 * must use. It returns `unevaluable`, **never** `no-match`, when the
 * expression is empty, oversized, ungrammatical, uses an unsupported node type
 * or operator, calls a function outside {@link SUPPORTED_FUNCTIONS} (including
 * every {@link GROUP_MEMBERSHIP_FUNCTIONS} entry **unless** `groups` is supplied),
 * references anything other than a `user.*` profile attribute, or does not reduce
 * to a boolean.
 *
 * @param expression - The rule's condition expression (untrusted Okta data).
 * @param user - The user to evaluate the condition against.
 * @param groups - The user's **complete** group list, enabling the `isMemberOf*`
 *   functions. Omit it rather than passing a partial list: see
 *   {@link RuleGroupContext}.
 * @returns The {@link RuleMatchOutcome}. Pure: no API calls, no code execution.
 */
export function tryEvaluateRuleExpression(
  expression: string,
  user: OktaUser,
  groups?: RuleGroupContext,
): RuleMatchOutcome {
  // Parsed once and shared by both gates below. jsep runs at most once per
  // expression, and the grammar walk at most once per group-context mode: both
  // are memoised on the {@link parseCache} entry.
  const entry = parseEntry(expression);
  const ast = entry?.ast;
  if (!entry || !ast) return 'unevaluable';

  // Gate 1 — grammar: is every node of the expression on the allow-list?
  if (!entrySupported(entry, ast, groups !== undefined)) return 'unevaluable';

  // Gate 2 — shape, and deliberately INDEPENDENT of gate 1: an expression can
  // be entirely allow-listed and still not be a condition (`user.department`,
  // `"Engineering"`, `String.toUpperCase(user.department)` all pass gate 1). A
  // condition that does not reduce to a boolean is not a condition we
  // understand, whatever it reduced to. Collapsing the two gates would turn
  // those into `no-match`, which membership attribution reads as a manual add.
  return verdictOf(walkAst(ast, { user, groups })).outcome;
}

/** Reject a node, attributing a reason code (never node text) to the observer. */
function reject(
  reason: RuleUnevaluableReason,
  options: GrammarWalkOptions,
  functionName?: string,
): false {
  options.onUnsupported?.(reason, functionName);
  return false;
}

/** Recursively check a parsed node against the allow-list. */
function isSupportedNode(node: jsep.Expression, options: GrammarWalkOptions = {}): boolean {
  // Only a parse root carries this: the text held a `;`, which SpEL has no token for.
  if (heldSemicolon(node)) return reject('semicolon', options);
  if (heldStrayComma(node)) return reject('stray-comma', options);
  if (isLiteral(node)) {
    const { value } = node;
    const supported =
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean';
    return supported || reject('unsupported-node', options);
  }
  if (isMemberExpression(node)) {
    // `x[n]` with a number-literal index: supported exactly when `x` is. Whether
    // `n` is inside the list is an evaluation question, answered with a reason.
    if (indexPositionOf(node) !== undefined) return isSupportedNode(node.object, options);
    const isUserObject = isIdentifier(node.object) && node.object.name === 'user';
    // Dotted access (`user.department`) needs an identifier property; computed
    // access (`user["cost center"]`) needs a string-literal one — `user[x]` and
    // nested computed access (`user["a"]["b"]`) are not. Both routes resolve
    // through the identical `resolveMember` lookup.
    const name = !isUserObject
      ? undefined
      : node.computed
        ? isLiteral(node.property) && typeof node.property.value === 'string'
          ? node.property.value
          : undefined
        : isIdentifier(node.property)
          ? node.property.name
          : undefined;
    if (name === undefined) return reject('unsupported-node', options);
    // Okta may refuse these reads outright, so no position in the rule protects them.
    if (USER_TOP_LEVEL_FIELDS.has(name)) return reject('top-level-field', options);
    if (USER_FIELDS_NOT_FETCHED.has(name)) return reject('field-not-fetched', options);
    return true;
  }
  if (isCallExpression(node)) {
    const name = resolvedCalleeName(node);
    if (name === INTERNAL_PROPERTY_CALLEE) {
      // A name Okta does not document may be refused outright, wherever it sits.
      if (node.arguments.length !== 1) return reject('fn-arity', options);
      const property = internalPropertyName(node);
      return (
        (property !== undefined && EVALUATED_INTERNAL_PROPERTIES.has(property)) ||
        reject('internal-property', options)
      );
    }
    const fn = name ? SUPPORTED_FUNCTIONS.get(name) : undefined;
    if (!fn) {
      if (!name || !GROUP_MEMBERSHIP_FUNCTIONS.has(name)) {
        return reject('unknown-fn', options, calleeName(node));
      }
      // Support for these tracks what the evaluation walk can actually do, so the
      // two never disagree: all seven, the regex variant included, are
      // supported exactly when a group list will be there to answer them. Whether
      // a given tenant pattern is inside the safe engine's subset is not a
      // grammar question — that decline surfaces from the evaluation walk.
      if (!options.hasGroupContext) return reject('group-membership-fn', options);
      const membershipFn = GROUP_MEMBERSHIP_IMPLEMENTATIONS.get(name);
      if (!membershipFn) return reject('group-membership-fn', options);
      const wrongArity = membershipFn.variadic
        ? node.arguments.length < 1
        : node.arguments.length !== 1;
      if (wrongArity) return reject('fn-arity', options);
      return node.arguments.every((argument) => isSupportedNode(argument, options));
    }
    if (!arityMatches(fn, node.arguments.length)) return reject('fn-arity', options);
    // Arrow, not a bare reference: `every` would otherwise pass the index as the
    // options object.
    return node.arguments.every((argument) => isSupportedNode(argument, options));
  }
  if (isUnaryExpression(node)) {
    if (node.operator === '-') {
      const supported = isLiteral(node.argument) && typeof node.argument.value === 'number';
      return supported || reject('unsupported-operator', options);
    }
    if (!NEGATION_OPERATORS.has(node.operator)) return reject('unsupported-node', options);
    return isSupportedNode(node.argument, options);
  }
  if (isBinaryExpression(node)) {
    if (STRICT_EQUALITY_OPERATORS.has(node.operator)) return reject('strict-equality', options);
    if (!SUPPORTED_BINARY_OPERATORS.has(node.operator)) {
      return reject('unsupported-operator', options);
    }
    if (isChainedComparison(node)) return reject('chained-comparison', options);
    return isSupportedNode(node.left, options) && isSupportedNode(node.right, options);
  }
  if (isBraceList(node)) {
    // Okta's `{a, b}` list. A hole cannot be written in braces (the parser
    // refuses it), a nested list literal is a shape the one-level operand model
    // does not carry, and every element must itself be supported.
    for (const element of node.elements) {
      if (!element || element.type === 'ArrayExpression')
        return reject('unsupported-node', options);
      if (!isSupportedNode(element, options)) return false;
    }
    return true;
  }
  if (isElvisExpression(node)) {
    // Okta's `value ?: fallback`: supported exactly when both sides are, as the
    // walk may read either.
    return isSupportedNode(node.left, options) && isSupportedNode(node.right, options);
  }
  if (isConditionalExpression(node)) {
    // Okta EL's `test ? a : b`. Supported exactly when all three parts are — the
    // mirror of `evaluateConditional`, which may have to read either branch (and
    // reads both when the test is unresolved).
    return (
      isSupportedNode(node.test, options) &&
      isSupportedNode(node.consequent, options) &&
      isSupportedNode(node.alternate, options)
    );
  }
  return reject('unsupported-node', options);
}

/** Whether an operator sits at SpEL's one relational level: `==`, `!=`, `<`, `>`, `<=`, `>=`, `matches`. */
export function isComparisonOperator(operator: string): boolean {
  return (
    EQUALITY_OPERATORS.has(operator) ||
    INEQUALITY_OPERATORS.has(operator) ||
    RELATIONAL_OPERATORS.has(operator) ||
    MATCHES_OPERATORS.has(operator)
  );
}

/**
 * Whether a comparison has another, unparenthesised, as an operand (`a < b == c`). SpEL's
 * relational level takes one operator, so its parser rejects the rule; jsep chains them.
 */
export function isChainedComparison(node: jsep.BinaryExpression): boolean {
  if (!isComparisonOperator(node.operator)) return false;
  return [node.left, node.right].some(
    (side) =>
      isBinaryExpression(side) && isComparisonOperator(side.operator) && !isParenthesised(side),
  );
}

/**
 * Check an already-parsed AST against the allow-list, defensively.
 *
 * Takes the AST rather than the expression text so {@link tryEvaluateRuleExpression}
 * can share one parse between this gate and {@link walkAst}. **Read-only:**
 * the node may come from {@link parseCache} and be shared with other calls.
 */
function canEvaluateAst(ast: jsep.Expression, options: GrammarWalkOptions = {}): boolean {
  try {
    return isSupportedNode(ast, options);
  } catch {
    // Defensive: a pathologically nested expression can exhaust the stack. No
    // reason has been recorded yet — a rejection would have returned instead of
    // recursing further.
    return reject('walk-failed', options);
  }
}

// AST seam — for callers that explain an expression rather than just evaluate
// it. Everything below reuses the one memoised parse and the one allow-list
// above; none of it parses, and none of it mutates a node.

/**
 * Outcome of {@link parseRuleExpression}: the shared AST, or why there isn't one.
 *
 * Discriminated on `ok` so the failure reason cannot be read off a success.
 */
export type ParsedRuleExpression =
  | {
      readonly ok: true;
      /**
       * The parsed tree. **Read-only**: it may be the memoised instance shared
       * with every other caller of this module.
       */
      readonly ast: jsep.Expression;
    }
  | {
      readonly ok: false;
      readonly reasonCode: Extract<RuleUnevaluableReason, 'empty' | 'too-long' | 'parse-error'>;
    };

/**
 * Parse a rule expression through the module's bounded parse memo, reporting
 * *why* it could not be parsed.
 *
 * Delegates to the same private parser {@link tryEvaluateRuleExpression} uses, so
 * jsep sees a given expression at most once; the reason is classified afterwards
 * from the input, not by a second parse attempt.
 *
 * @param expression - The rule's condition expression (untrusted Okta data).
 * @returns The shared AST, or a {@link RuleUnevaluableReason} for the failure.
 */
export function parseRuleExpression(expression: string): ParsedRuleExpression {
  const ast = parseExpression(expression);
  if (ast) return { ok: true, ast };
  if (!expression || !expression.trim()) return { ok: false, reasonCode: 'empty' };
  if (expression.length > MAX_EXPRESSION_LENGTH) return { ok: false, reasonCode: 'too-long' };
  return { ok: false, reasonCode: 'parse-error' };
}

/** Whether a node is on the allow-list, and if not, which rule rejected it. */
export type RuleNodeSupport =
  | { readonly supported: true }
  | {
      readonly supported: false;
      readonly reasonCode: RuleUnevaluableReason;
      /** The function an `unknown-fn` names, when the callee has a name. */
      readonly functionName?: string;
    };

/**
 * Grammar-gate one already-parsed node, surfacing the reason code the walk would
 * otherwise only have written to a debug line.
 *
 * The same allow-list walk {@link tryEvaluateRuleExpression} applies as its
 * grammar gate, exposed so it can run against a sub-tree: a clause-level
 * explainer therefore cannot drift from what the evaluator answers.
 *
 * @param node - A node from {@link parseRuleExpression}. Treated as read-only.
 * @param options - Set `hasGroupContext` when a {@link RuleGroupContext} will be
 *   supplied at evaluation time, so the `isMemberOf*` calls this gate would
 *   otherwise reject are recognised as answerable.
 * @returns Supported, or the **first** reason the walk rejected it.
 */
export function checkRuleNodeSupport(
  node: jsep.Expression,
  options: { readonly hasGroupContext?: boolean } = {},
): RuleNodeSupport {
  let reasonCode: RuleUnevaluableReason | undefined;
  let functionName: string | undefined;
  const supported = canEvaluateAst(node, {
    hasGroupContext: options.hasGroupContext,
    onUnsupported: (reason, name) => {
      if (reasonCode !== undefined) return;
      reasonCode = reason;
      functionName = name;
    },
  });
  return supported
    ? { supported: true }
    : {
        supported: false,
        reasonCode: reasonCode ?? 'walk-failed',
        ...namedFunction(functionName),
      };
}

/**
 * A node's resolved value, or why the three-valued walk could not resolve it.
 * `orStops` marks a `false` reached past a part Okta may stop on: as a condition it
 * fails either way, since a stop matches no one, but it is not a known value.
 */
export type RuleNodeEvaluation =
  | { readonly resolved: true; readonly value: RuleExprValue; readonly orStops?: true }
  | {
      readonly resolved: false;
      readonly reasonCode: RuleUnevaluableReason;
      /** The function an `unknown-fn` names, when the callee has a name. */
      readonly functionName?: string;
    };

/**
 * Evaluate one already-parsed node against a user, surfacing {@link UNRESOLVED}
 * as a reason code instead of silently collapsing it.
 *
 * The `resolved: false` case is the {@link UNRESOLVED} sentinel reported rather
 * than discarded. A caller must never present it as "did not match". A `false` reached
 * past a part Okta may stop on carries `orStops`; any other value reached that way
 * reports `may-throw`, since it is not a value this node is known to have. Readings that
 * are each `false` or `null` read as an `orStops` false; others report their reason.
 *
 * @param node - A node from {@link parseRuleExpression}. Treated as read-only.
 * @param options - {@link RuleEvaluationOptions}; the seam for future context.
 * @returns The resolved value (**PII**: render, never log) or a reason code.
 */
export function evaluateRuleNode(
  node: jsep.Expression,
  options: RuleEvaluationOptions,
): RuleNodeEvaluation {
  const walk = walkAst(node, options);
  if (isUnresolved(walk.result)) {
    return {
      resolved: false,
      reasonCode: walk.reasonCode ?? 'operand-type',
      ...namedFunction(walk.functionName),
    };
  }
  if (isReadings(walk.result)) {
    return failsEveryReading(walk.result)
      ? { resolved: true, value: false, orStops: true }
      : { resolved: false, reasonCode: walk.result.reason };
  }
  if (walk.mayThrow) {
    return walk.result === false
      ? { resolved: true, value: false, orStops: true }
      : { resolved: false, reasonCode: walk.stopReason };
  }
  return { resolved: true, value: walk.result };
}

/** A user with every profile attribute unset, for {@link ruleNodeMayStop}. */
const UNSET_PROBE: OktaUser = { id: '00uPROBE', status: 'ACTIVE', profile: {} } as OktaUser;

/**
 * Whether one node, read for a user whose every profile attribute is unset, passes a part
 * Okta may stop on (ADR 0037): it reads "false, or the rule stops". Group functions are
 * answered against an empty group list, and the account status reads `ACTIVE`, so only an
 * unset attribute can mark it. Under `||` and `&&` such a node's position decides whether
 * the walk reaches it, so moving it can change a verdict between `match` and withheld.
 *
 * @param node - A parsed node. Treated as read-only.
 * @returns `true` when the walk marks a stop; `false` for a node the gate refuses.
 */
export function ruleNodeMayStop(node: jsep.Expression): boolean {
  if (!checkRuleNodeSupport(node, { hasGroupContext: true }).supported) return false;
  const walk = walkAst(node, { user: UNSET_PROBE, groups: [] });
  // A bare `null` standing as a condition reads false or stops too, once `&&` or `||` reads it.
  const { result } = walk;
  const missing = result === null || (isReadings(result) && result.values.includes(null));
  return walk.mayThrow || missing;
}

/**
 * {@link RuleMatchOutcome} plus the reason behind an `unevaluable` answer.
 *
 * `RuleMatchOutcome` stays a bare 3-string union; this discriminated union
 * carries the detail alongside it. `reasonCode` is reachable only on the
 * `unevaluable` arm, so no caller can read a reason off a real match.
 */
export type RuleMatchResult =
  | { readonly outcome: 'match' }
  | { readonly outcome: 'no-match' }
  | {
      readonly outcome: 'unevaluable';
      readonly reasonCode: RuleUnevaluableReason;
      /** The function an `unknown-fn` names, when the callee has a name. */
      readonly functionName?: string;
    };

/**
 * Evaluate an already-parsed rule condition, with the reason for an
 * `unevaluable` answer.
 *
 * Applies the same two independent gates as {@link tryEvaluateRuleExpression}:
 * the grammar gate, then "did it reduce to a boolean?". They stay separate
 * because `user.department` and `"Engineering"` are allow-listed yet are not
 * conditions, and collapsing the gates would report them as `no-match`.
 *
 * @param ast - A node from {@link parseRuleExpression}. Treated as read-only.
 * @param options - {@link RuleEvaluationOptions}.
 * @returns A {@link RuleMatchResult}; `no-match` only when fully understood.
 */
export function evaluateParsedRule(
  ast: jsep.Expression,
  options: RuleEvaluationOptions,
): RuleMatchResult {
  // The gate must be told what the walk will have: with a group list in hand the
  // `isMemberOf*` calls it would otherwise reject are answerable.
  const support = checkRuleNodeSupport(ast, { hasGroupContext: options.groups !== undefined });
  if (!support.supported) {
    return {
      outcome: 'unevaluable',
      reasonCode: support.reasonCode,
      ...namedFunction(support.functionName),
    };
  }

  return verdictOf(walkAst(ast, options));
}

/**
 * {@link tryEvaluateRuleExpression} with the reason code attached.
 *
 * Returns exactly the same outcome as `tryEvaluateRuleExpression` for every
 * input (a test table pins that agreement) and adds the payload the UI needs to
 * say *why* it cannot tell. Like that function it never answers `no-match` for an
 * expression it merely failed to understand.
 *
 * @param expression - The rule's condition expression (untrusted Okta data).
 * @param user - The user to evaluate the condition against.
 * @param groups - The user's **complete** group list, enabling the `isMemberOf*`
 *   functions. Omit it rather than passing a partial list: see
 *   {@link RuleGroupContext}.
 * @returns A {@link RuleMatchResult}. Pure: no API calls, no code execution.
 */
export function tryEvaluateRuleExpressionDetailed(
  expression: string,
  user: OktaUser,
  groups?: RuleGroupContext,
): RuleMatchResult {
  const parsed = parseRuleExpression(expression);
  if (!parsed.ok) return { outcome: 'unevaluable', reasonCode: parsed.reasonCode };
  return evaluateParsedRule(parsed.ast, { user, groups });
}
