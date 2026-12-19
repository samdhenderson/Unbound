/**
 * @module shared/rules/conformance/conformanceTypes
 * @description The row shape of the rule-evaluator conformance corpus: an expression, a fixture,
 * the expected result and the evidence for it. See docs/rule-expression.md, "Conformance corpus".
 */
import type { RuleMatchResult, RuleUnevaluableReason } from '../../ruleEvaluator';
import type { ConformanceFixtureName } from './conformanceFixtures';

/** The Okta page a `documented` row quotes. */
type OktaPage =
  /** developer.okta.com/docs/reference/okta-expression-language/ */
  | 'el'
  /** developer.okta.com/docs/reference/okta-expression-language-in-identity-engine/ */
  | 'el-oie'
  /** help.okta.com, Create group rules */
  | 'help-create-group-rules';

/** A short quotation from an Okta reference page. */
export interface OktaCitation {
  readonly page: OktaPage;
  readonly quote: string;
}

/**
 * One way of reading Okta where its reference is silent. An `agreed` row names the readings
 * that all give its verdict; a `suspect` row names the ones that diverge.
 */
export type Reading =
  /** A predicate given a missing value answers false. */
  | 'false'
  /** A function given a missing value returns null, and null flows on. */
  | 'null'
  /** A function reads a missing value as empty text. */
  | 'empty-text'
  /** Okta stops evaluating, and a stopped rule matches no one. */
  | 'stop'
  /** SpEL's comparator: null orders below every value. */
  | 'null-orders-lowest'
  /** SpEL's equality: unlike types are unequal, numbers compare by value. */
  | 'spel-equality'
  /** Values of unlike types are converted before comparing. */
  | 'coercing-equality'
  /** Unlike types are unequal, even `5` and `5.0`. */
  | 'strict-types'
  /** A number, boolean or null joined with `+` becomes text, as in SpEL. */
  | 'text-conversion'
  /** Text orders lexicographically, as SpEL compares strings. */
  | 'lexicographic'
  | 'case-sensitive'
  | 'case-insensitive'
  /** A pattern must match the whole name or value. */
  | 'full-match'
  /** A pattern matches anywhere in the name or value. */
  | 'find'
  /** A leading `/` in a group-name pattern is a delimiter, not text. */
  | 'slash-delimiter'
  /** A function's target text is literal. */
  | 'literal-target'
  /** A function's target text is a regular expression. */
  | 'regex-target'
  /** A substring past the end is clamped to the text. */
  | 'clamped-range'
  /** A not-found separator answers a value, as Apache Commons Lang's substring helpers do. */
  | 'value-when-not-found'
  /** A `null` separator, search, replacement or key is ignored, as Apache Commons Lang does. */
  | 'argument-ignored'
  /** `String.join` skips a `null` item. */
  | 'skips-null'
  /** A `null` joined to text renders as the text `null`, as Java's `String.valueOf` does. */
  | 'null-text'
  /** An attribute's text in an `Arrays` slot is converted, as text written in the call is. */
  | 'csv-converted'
  /** `AND` binds tighter than `OR`, and `?:` looser than `==`, as in SpEL. */
  | 'spel-precedence'
  /** Operators apply left to right with equal precedence. */
  | 'left-to-right'
  /** `AND`/`OR` stop once the left side decides, as in SpEL. */
  | 'short-circuit'
  /** Both sides of `AND`/`OR` are evaluated. */
  | 'eager'
  /** Okta parses the syntax as SpEL does. */
  | 'spel-grammar'
  /** Okta accepts the function or attribute and evaluates it. */
  | 'accepted'
  /** Okta refuses the rule at save, so it never runs. */
  | 'refused-at-save';

/**
 * The questions no Okta page settles and a live-org check would, each with its wording: the
 * list of what a withheld or suspect row waits on.
 */
export const OPEN_QUESTIONS = {
  'null-in-function':
    'What a String, Arrays or group function, an index or `+` does with a missing value.',
  'null-ordering': 'What `<`, `<=`, `>` and `>=` do with a missing value on one side.',
  'null-negation':
    'Whether `!` over a missing value reads false or stops, beyond the observed standalone case.',
  'non-boolean-truth': 'What text, a number, a list or null does as a truth value or under `!`.',
  'case-sensitivity':
    'Whether `==`, the String predicates, `Arrays.contains` and the group-name functions ignore letter case.',
  'regex-full-match':
    'Whether `isMemberOfGroupNameRegex` needs a full match, and what a leading `/` means.',
  'matches-semantics':
    'Whether the deprecated `matches` operator matches the whole value or a part, and which flags it reads.',
  'csv-in-arrays':
    'How comma-separated text in an `Arrays.*` list slot is split, trimmed and typed.',
  'top-level-read': 'What Okta does with `user.id` and the other top-level reads in a rule.',
  'internal-property':
    'What `user.getInternalProperty` does with another name, a non-literal or the wrong argument count.',
  'unknown-attribute': 'What Okta does with an attribute its schema does not have.',
  'undocumented-function':
    'Whether Okta accepts a function its reference does not list (facts `stringEndsWithAccepted`, `anyGroupNameAccepted`).',
  'allowed-in-rules': 'Whether a documented function may be used in a group-rule condition.',
  'mixed-type-comparison': 'How values of unlike types compare, or are passed to a function.',
  'string-ordering': 'Whether and how `<`, `>`, `<=` and `>=` order text.',
  precedence: 'How `AND`, `OR` and `?:` bind when not parenthesised.',
  'short-circuit': 'Whether `AND` and `OR` skip their right side once the left decides.',
  'spel-syntax': 'Whether Okta accepts SpEL syntax its reference does not show.',
  'index-out-of-range': 'What an index past the end of a list answers.',
  'substring-bounds': 'What `String.substring` does past the end of the text.',
  'substring-not-found':
    'What `substringAfter` and `substringBefore` answer when the separator is absent.',
  'replace-target': 'Whether `String.replace` reads its target as a pattern.',
  'constant-condition': 'Whether a condition that reads nothing (`true`) is accepted.',
} as const;

/** A key of {@link OPEN_QUESTIONS}. */
export type OpenQuestion = keyof typeof OPEN_QUESTIONS;

/**
 * The evidence for a row's expected result.
 *
 * - `documented`: an Okta page states the behaviour.
 * - `observed`: an ADR records it as observed in a live org.
 * - `agreed`: undocumented, but every reading considered gives this verdict.
 * - `withheld`: undocumented and the readings diverge, so the panel gives no verdict.
 * - `gap`: Okta documents an answer, or every reading agrees on one, and the evaluator refuses
 *   today. `expected` is today's refusal; `should` is the answer it gives once supported.
 * - `suspect`: the evaluator gives a verdict today that no evidence above supports. `expected`
 *   pins today's verdict so a change is seen; the readings that diverge are named.
 */
export type ConformanceBasis =
  | { readonly kind: 'documented'; readonly cite: OktaCitation }
  | { readonly kind: 'observed'; readonly record: string }
  | { readonly kind: 'agreed'; readonly readings: readonly Reading[] }
  | { readonly kind: 'withheld'; readonly question: OpenQuestion }
  | {
      readonly kind: 'gap';
      readonly should: 'match' | 'no-match';
      readonly toward:
        | { readonly kind: 'documented'; readonly cite: OktaCitation }
        | { readonly kind: 'agreed'; readonly readings: readonly Reading[] };
    }
  | {
      readonly kind: 'suspect';
      readonly question: OpenQuestion;
      readonly readings: readonly Reading[];
      readonly risk: 'high' | 'medium' | 'low';
    };

/** One kind of {@link ConformanceBasis}. */
export type ConformanceBasisKind = ConformanceBasis['kind'];

/** One conformance row: an expression evaluated for one fixture. */
export interface ConformanceRow {
  readonly expression: string;
  readonly fixture: ConformanceFixtureName;
  readonly expected: RuleMatchResult;
  readonly basis: ConformanceBasis;
  /** The row's number in the 2026-12-17 audit's 185-expression probe matrix, when it has one. */
  readonly audit?: number;
}

/** A fixture's cell in {@link row}: the expected result and its basis. */
type Cell = readonly [RuleMatchResult, ConformanceBasis];

/** The rows for one expression, one per fixture given. */
export function row(
  expression: string,
  audit: number | undefined,
  cells: Partial<Record<ConformanceFixtureName, Cell>>,
): ConformanceRow[] {
  return (Object.entries(cells) as [ConformanceFixtureName, Cell][]).map(
    ([fixture, [expected, basis]]) => ({ expression, fixture, expected, basis, audit }),
  );
}

export const MATCH: RuleMatchResult = { outcome: 'match' };
export const NO_MATCH: RuleMatchResult = { outcome: 'no-match' };

/** An `unevaluable` result with its reason code. */
export function refused(reasonCode: RuleUnevaluableReason): RuleMatchResult {
  return { outcome: 'unevaluable', reasonCode };
}

/** An `unknown-fn` result naming the function, as the evaluator carries it. */
export function unknownFn(functionName: string): RuleMatchResult {
  return { outcome: 'unevaluable', reasonCode: 'unknown-fn', functionName };
}

export function cite(page: OktaPage, quote: string): OktaCitation {
  return { page, quote };
}

export function documented(citation: OktaCitation): ConformanceBasis {
  return { kind: 'documented', cite: citation };
}

export function observed(record: string): ConformanceBasis {
  return { kind: 'observed', record };
}

export function agreed(...readings: Reading[]): ConformanceBasis {
  return { kind: 'agreed', readings };
}

export function withheld(question: OpenQuestion): ConformanceBasis {
  return { kind: 'withheld', question };
}

export function suspect(
  question: OpenQuestion,
  risk: 'high' | 'medium' | 'low',
  ...readings: Reading[]
): ConformanceBasis {
  return { kind: 'suspect', question, readings, risk };
}

/** Rows per basis kind, so the corpus's totals are checkable. */
export function summarizeConformance(
  rows: readonly ConformanceRow[],
): Record<ConformanceBasisKind, number> {
  const counts: Record<ConformanceBasisKind, number> = {
    documented: 0,
    observed: 0,
    agreed: 0,
    withheld: 0,
    gap: 0,
    suspect: 0,
  };
  for (const { basis } of rows) counts[basis.kind] += 1;
  return counts;
}

/** The open questions the withheld and suspect rows wait on, sorted. */
export function openQuestions(rows: readonly ConformanceRow[]): OpenQuestion[] {
  const keys = new Set<OpenQuestion>();
  for (const { basis } of rows) {
    if (basis.kind === 'withheld' || basis.kind === 'suspect') keys.add(basis.question);
  }
  return [...keys].sort();
}
