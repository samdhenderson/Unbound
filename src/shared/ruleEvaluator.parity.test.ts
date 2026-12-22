/*
 * Outcome-parity table for `ruleEvaluator`.
 *
 * This file is a *characterization* suite: it pins the observable outcome of
 * `tryEvaluateRuleExpression` and of the grammar gate for a broad matrix of
 * expressions, without asserting anything about how those outcomes are reached.
 *
 * `tryEvaluateRuleExpression` is the API membership attribution depends on, so a
 * red row here is a semantic regression in the one place a wrong answer becomes a
 * wrong access decision.
 *
 * It overlaps `ruleEvaluator.test.ts` in places: that file documents intent
 * case-by-case, this one is an exhaustive table.
 */
import { describe, it, expect } from 'vitest';
import {
  checkRuleNodeSupport,
  parseRuleExpression,
  tryEvaluateRuleExpression,
  GROUP_MEMBERSHIP_FUNCTIONS,
  REFUSED_FUNCTIONS,
  SUPPORTED_FUNCTIONS,
  type RuleMatchOutcome,
} from './ruleEvaluator';
import type { OktaUser } from './types';

/**
 * The whole-expression grammar gate, composed from the two live entry points:
 * `checkRuleNodeSupport(ast, {})` runs the same allow-list walk on the same
 * memoised parse the evaluator uses.
 */
const gateAccepts = (expression: string): boolean => {
  const parsed = parseRuleExpression(expression);
  return parsed.ok && checkRuleNodeSupport(parsed.ast).supported;
};

// ---------------------------------------------------------------------------
// Fixture — obviously fake placeholders only.
// ---------------------------------------------------------------------------

/**
 * One user, used by every row of the outcome table. Attribute types are chosen so
 * the table can exercise a string, a number, a boolean, an array (stringified) and
 * an absent attribute without swapping fixtures between rows.
 */
const user: OktaUser = {
  id: '00uFAKE0000000000000',
  status: 'ACTIVE',
  profile: {
    login: 'user@example.com',
    email: 'user@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    department: 'Engineering',
    title: 'Developer',
    city: 'San Francisco',
    // Custom attributes (the `[key: string]: any` extension point) carry the
    // non-string types; the declared profile fields are all `string`.
    headcount: 42,
    isContractor: true,
    roles: ['admin', 'dev'],
    // Present and explicitly `null`, which is a different fact from absent and
    // must stay reachable from the table: `user.andy == null` has to resolve to
    // `null == null` for the word-boundary rows below to be testing the
    // boundary rather than the absent-attribute path.
    andy: null,
    orbit: null,
    notes: null,
    // A negative numeric attribute, for the unary-minus relational rows, and a
    // custom attribute whose name is not a valid bare identifier — reachable
    // only through computed access.
    floor: -1,
    'cost center': 'CC-9',
  },
};

/**
 * `MAX_EXPRESSION_LENGTH` is module-private, so the boundary rows re-state it.
 * Keep in sync with `ruleEvaluator.ts`.
 */
const MAX_EXPRESSION_LENGTH = 4096;

/** A grammatical, gate-passing expression padded to exactly `totalLength` chars. */
function paddedExpression(totalLength: number): string {
  const prefix = 'user.department == "';
  const pad = 'x'.repeat(totalLength - prefix.length - 1);
  return `${prefix}${pad}"`;
}

/**
 * A sub-expression that PASSES the gate but resolves to UNRESOLVED at evaluation
 * time: `>` is allow-listed, but `evaluateRelational` gives up on a list against a
 * number. (Text against a number now reads false or a stop, ADR 0039.) This is the only way to observe three-valued propagation
 * through the gated API — a group-membership call would be rejected by the gate
 * before the Kleene logic ever runs.
 */
const UNRESOLVED_CLAUSE = 'user.roles > 5';
/** A clause whose value is unknown to us but which Okta answers without stopping. */
const UNKNOWN_VALUE_CLAUSE = 'user.roles == "x"';

interface OutcomeCase {
  name: string;
  expression: string;
  expected: RuleMatchOutcome;
}

interface GateCase {
  name: string;
  expression: string;
  expected: boolean;
}

// ---------------------------------------------------------------------------
// Table 1 — tryEvaluateRuleExpression(expression, user)
// ---------------------------------------------------------------------------

const OUTCOME_CASES: readonly OutcomeCase[] = [
  // --- user.<attr> reads, one row per resolved value type ------------------
  {
    name: 'string attribute, equal',
    expression: 'user.department == "Engineering"',
    expected: 'match',
  },
  {
    name: 'string attribute, unequal',
    expression: 'user.department == "Sales"',
    expected: 'no-match',
  },
  {
    name: 'string attribute with spaces',
    expression: 'user.city == "San Francisco"',
    expected: 'match',
  },
  { name: 'number attribute, equal', expression: 'user.headcount == 42', expected: 'match' },
  {
    name: 'number attribute vs string literal is strict (no coercion)',
    expression: 'user.headcount == "42"',
    expected: 'no-match',
  },
  { name: 'boolean attribute, equal', expression: 'user.isContractor == true', expected: 'match' },
  {
    name: 'boolean attribute, negated',
    expression: '!user.isContractor',
    expected: 'no-match',
  },
  {
    // An attribute this profile does not carry *is* `null` — the only way Okta
    // reports "no value" — so it compares rather than declining. The
    // `user.status` row below guards the other half: a top-level field is never
    // read off the profile.
    name: 'absent attribute compares equal to null',
    expression: 'user.division == null',
    expected: 'match',
  },
  {
    name: 'absent attribute is not equal to a string',
    expression: 'user.division == "Platform"',
    expected: 'no-match',
  },
  {
    name: 'absent attribute is unequal to a string — the direction SpEL gives',
    expression: 'user.division != "Platform"',
    expected: 'match',
  },
  {
    // SpEL orders null lowest; a stop misses too.
    name: 'an absent attribute ordered above a value misses',
    expression: 'user.division > "Platform"',
    expected: 'no-match',
  },
  {
    // ADR 0039, test 5: null orders lowest without stopping.
    name: 'an absent attribute ordered below a value matches',
    expression: 'user.division < "Platform"',
    expected: 'match',
  },
  {
    name: 'a string predicate over an absent attribute is false',
    expression: 'String.stringContains(user.division, "Plat")',
    expected: 'no-match',
  },
  {
    // ADR 0039, tests 2 and 3.
    name: 'String.len over an absent attribute is 0',
    expression: 'String.len(user.division) == 0',
    expected: 'match',
  },
  {
    name: 'a value-returning string function over an absent attribute still declines',
    expression: 'String.toUpperCase(user.division) == ""',
    expected: 'unevaluable',
  },
  {
    name: 'an attribute present and explicitly null still compares as null',
    expression: 'user.andy == null',
    expected: 'match',
  },
  {
    // Okta documents that a group rule cannot read `user.status` directly.
    name: 'a top-level user field is withheld in a group rule',
    expression: 'user.status == "ACTIVE"',
    expected: 'unevaluable',
  },
  {
    name: 'the account status reads through user.getInternalProperty',
    expression: 'user.getInternalProperty("status") == "ACTIVE"',
    expected: 'match',
  },
  {
    name: 'the account status can answer no-match',
    expression: 'user.getInternalProperty("status") == "SUSPENDED"',
    expected: 'no-match',
  },
  {
    // ADR 0039, test 4: stringContains neither stopped nor gave null.
    name: 'a negated stringContains over an absent attribute matches',
    expression: '!String.stringContains(user.division, "Plat")',
    expected: 'match',
  },
  {
    name: 'a negated startsWith over an absent attribute withholds: false or a throw',
    expression: '!String.startsWith(user.division, "Plat")',
    expected: 'unevaluable',
  },
  {
    name: 'a user field this panel does not carry stays unevaluable, never null',
    expression: 'user.credentials == null',
    expected: 'unevaluable',
  },
  {
    // Was `match`, on the strength of `String(['admin','dev']) === 'admin,dev'`.
    // An array is an array: `==` cannot compare one, and `Arrays.*` is how it is
    // asked about.
    name: 'a multi-valued attribute is not its joined string',
    expression: 'user.roles == "admin,dev"',
    expected: 'unevaluable',
  },

  // --- symbolic operators ---------------------------------------------------
  { name: '== satisfied', expression: 'user.title == "Developer"', expected: 'match' },
  // `===` and `!==` are JavaScript's; SpEL has no such token, so the rule is withheld.
  { name: '=== withheld', expression: 'user.title === "Developer"', expected: 'unevaluable' },
  { name: '!= satisfied', expression: 'user.title != "Manager"', expected: 'match' },
  { name: '!== withheld', expression: 'user.title !== "Developer"', expected: 'unevaluable' },
  { name: '< on numbers', expression: 'user.headcount < 100', expected: 'match' },
  { name: '> on numbers', expression: 'user.headcount > 100', expected: 'no-match' },
  { name: '<= on numbers (boundary)', expression: 'user.headcount <= 42', expected: 'match' },
  { name: '>= on numbers (boundary)', expression: 'user.headcount >= 43', expected: 'no-match' },
  {
    name: '&& with both conjuncts satisfied',
    expression: 'user.department == "Engineering" && user.title == "Developer"',
    expected: 'match',
  },
  {
    name: '|| with one disjunct satisfied',
    expression: 'user.department == "Sales" || user.title == "Developer"',
    expected: 'match',
  },
  {
    name: 'parentheses group as written',
    expression:
      '(user.department == "Sales" || user.department == "Engineering") && user.city == "San Francisco"',
    expected: 'match',
  },
  {
    name: '! applied to a parenthesised comparison',
    expression: '!(user.department == "Sales")',
    expected: 'match',
  },
  {
    // ADR 0039, tests 7 and 14: ! over text stops, a no-match for that user.
    name: '! over a text attribute stops',
    expression: '!user.department',
    expected: 'no-match',
  },
  {
    name: '! over a number attribute is unevaluable',
    expression: '!user.headcount',
    expected: 'unevaluable',
  },
  {
    name: '! over a missing value throws in Okta, which does not match the user',
    expression: '!user.costCenter',
    expected: 'no-match',
  },

  // --- Okta word-form operators --------------------------------------------
  {
    name: 'word form: eq satisfied',
    expression: 'user.department eq "Engineering"',
    expected: 'match',
  },
  {
    name: 'word form: eq unsatisfied',
    expression: 'user.department eq "Sales"',
    expected: 'no-match',
  },
  { name: 'word form: ne satisfied', expression: 'user.department ne "Sales"', expected: 'match' },
  {
    name: 'word form: ne unsatisfied',
    expression: 'user.department ne "Engineering"',
    expected: 'no-match',
  },
  {
    name: 'word form: lowercase and',
    expression: 'user.department eq "Engineering" and user.city eq "San Francisco"',
    expected: 'match',
  },
  {
    name: 'word form: uppercase AND',
    expression: 'user.department eq "Engineering" AND user.city eq "Berlin"',
    expected: 'no-match',
  },
  {
    name: 'word form: lowercase or',
    expression: 'user.department eq "Sales" or user.city eq "San Francisco"',
    expected: 'match',
  },
  {
    name: 'word form: uppercase OR',
    expression: 'user.department eq "Sales" OR user.city eq "Berlin"',
    expected: 'no-match',
  },
  {
    name: 'word-form operators do not swallow attributes that start with them',
    // jsep's identifier boundary check keeps `andy`/`orbit` whole. Both are
    // present and null on the fixture, so a `match` here proves the boundary
    // held rather than that both reads failed the same way.
    expression: 'user.andy == null and user.orbit == null',
    expected: 'match',
  },
  {
    name: 'the NOT word form negates, and does not swallow an attribute',
    // `NOT`/`not` are registered as unary operators; the same boundary check
    // keeps `user.notes` an attribute rather than `not` applied to `es`.
    expression: 'NOT user.isContractor == false and user.notes == null',
    expected: 'match',
  },
  {
    name: 'the lowercase not word form negates too',
    expression: 'not user.isContractor',
    expected: 'no-match',
  },

  // --- three-valued (Kleene) propagation ------------------------------------
  {
    name: 'an operand Okta may stop on || true → unevaluable (ADR 0037)',
    expression: `${UNRESOLVED_CLAUSE} || user.department == "Engineering"`,
    expected: 'unevaluable',
  },
  {
    name: 'Kleene: unknown value || true → match',
    expression: `${UNKNOWN_VALUE_CLAUSE} || user.department == "Engineering"`,
    expected: 'match',
  },
  {
    name: 'Kleene: true || unresolved → match (operand order does not matter)',
    expression: `user.department == "Engineering" || ${UNRESOLVED_CLAUSE}`,
    expected: 'match',
  },
  {
    name: 'Kleene: unresolved && false → no-match',
    expression: `${UNRESOLVED_CLAUSE} && user.department == "Sales"`,
    expected: 'no-match',
  },
  {
    name: 'Kleene: false && unresolved → no-match (operand order does not matter)',
    expression: `user.department == "Sales" && ${UNRESOLVED_CLAUSE}`,
    expected: 'no-match',
  },
  {
    name: 'Kleene: unresolved && true → unevaluable',
    expression: `${UNRESOLVED_CLAUSE} && user.department == "Engineering"`,
    expected: 'unevaluable',
  },
  {
    name: 'Kleene: unresolved || false → unevaluable',
    expression: `${UNRESOLVED_CLAUSE} || user.department == "Sales"`,
    expected: 'unevaluable',
  },
  {
    name: 'Kleene: !unresolved → unevaluable',
    expression: `!(${UNRESOLVED_CLAUSE})`,
    expected: 'unevaluable',
  },
  {
    name: 'Kleene: relational on strings is unresolved, not false',
    expression: UNRESOLVED_CLAUSE,
    expected: 'unevaluable',
  },
  {
    name: 'Kleene: an unresolved argument poisons an allow-listed call',
    // Gate-passing (arity + node types are fine); `asString` gives up on a number.
    expression: 'String.startsWith(user.headcount, "4")',
    expected: 'unevaluable',
  },

  // --- SUPPORTED_FUNCTIONS: one matching + one non-matching row each ---------
  {
    name: 'String.toUpperCase matching',
    expression: 'String.toUpperCase(user.department) == "ENGINEERING"',
    expected: 'match',
  },
  {
    name: 'String.toUpperCase non-matching',
    expression: 'String.toUpperCase(user.department) == "Engineering"',
    expected: 'no-match',
  },
  {
    name: 'String.toLowerCase matching',
    expression: 'String.toLowerCase(user.department) == "engineering"',
    expected: 'match',
  },
  {
    name: 'String.toLowerCase non-matching',
    expression: 'String.toLowerCase(user.department) == "ENGINEERING"',
    expected: 'no-match',
  },
  { name: 'String.len matching', expression: 'String.len(user.firstName) == 3', expected: 'match' },
  {
    name: 'String.len non-matching',
    expression: 'String.len(user.firstName) == 4',
    expected: 'no-match',
  },
  {
    name: 'String.stringContains matching',
    expression: 'String.stringContains(user.email, "@example.com")',
    expected: 'match',
  },
  {
    name: 'String.stringContains non-matching',
    expression: 'String.stringContains(user.email, "@other.example")',
    expected: 'no-match',
  },
  {
    name: 'String.startsWith matching',
    expression: 'String.startsWith(user.firstName, "Ad")',
    expected: 'match',
  },
  {
    name: 'String.startsWith non-matching (case-sensitive)',
    expression: 'String.startsWith(user.firstName, "ad")',
    expected: 'no-match',
  },
  {
    // ADR 0039, test 26: Okta refuses String.endsWith in a group rule at save.
    name: 'String.endsWith is refused at save',
    expression: 'String.endsWith(user.email, "example.com")',
    expected: 'unevaluable',
  },
  {
    name: 'String.join matching',
    expression: 'String.join("-", user.firstName, user.lastName) == "Ada-Lovelace"',
    expected: 'match',
  },
  {
    name: 'String.join non-matching',
    expression: 'String.join("-", user.firstName, user.lastName) == "Ada Lovelace"',
    expected: 'no-match',
  },
  {
    name: 'String.join with two strings',
    expression: 'String.join(" ", user.firstName, user.lastName) == "Ada Lovelace"',
    expected: 'match',
  },
  {
    name: 'String.join with four strings',
    expression:
      'String.join("/", user.firstName, user.lastName, user.city, user.title) == "Ada/Lovelace/San Francisco/Developer"',
    expected: 'match',
  },
  {
    // Rendered "null" or "", skipped, or a stop: none gives "x".
    name: 'String.join with a null at the fourth position misses a value no rendering gives',
    expression: 'String.join("/", user.firstName, user.lastName, user.city, user.andy) == "x"',
    expected: 'no-match',
  },
  {
    name: 'String.join with no string to join',
    expression: 'String.join("/") == ""',
    expected: 'unevaluable',
  },
  {
    name: 'String.removeSpaces matching',
    expression: 'String.removeSpaces(user.city) == "SanFrancisco"',
    expected: 'match',
  },
  {
    name: 'String.removeSpaces non-matching',
    expression: 'String.removeSpaces(user.city) == "San Francisco"',
    expected: 'no-match',
  },
  {
    name: 'String.replace matching',
    expression: 'String.replace(user.city, "San ", "") == "Francisco"',
    expected: 'match',
  },
  {
    name: 'String.replace non-matching',
    expression: 'String.replace(user.city, "San ", "") == "San Francisco"',
    expected: 'no-match',
  },
  {
    name: 'String.substring matching',
    expression: 'String.substring(user.email, 0, 4) == "user"',
    expected: 'match',
  },
  {
    name: 'String.substring non-matching',
    expression: 'String.substring(user.email, 0, 4) == "USER"',
    expected: 'no-match',
  },
  {
    // ADR 0039, test 39.
    name: 'String.substring clamps an end past the text',
    expression: 'String.substring(user.firstName, 0, 99) == "Ada"',
    expected: 'match',
  },
  {
    name: 'String.substringAfter matching',
    expression: 'String.substringAfter(user.email, "@") == "example.com"',
    expected: 'match',
  },
  {
    name: 'String.substringAfter non-matching',
    expression: 'String.substringAfter(user.email, "@") == "other.example"',
    expected: 'no-match',
  },
  {
    // ADR 0039, test 40: an absent separator gives empty text.
    name: 'String.substringAfter gives empty text when the separator is absent',
    expression: 'String.substringAfter(user.firstName, "@") == ""',
    expected: 'match',
  },
  {
    name: 'String.substringBefore matching',
    expression: 'String.substringBefore(user.email, "@") == "user"',
    expected: 'match',
  },
  {
    name: 'String.substringBefore non-matching',
    expression: 'String.substringBefore(user.email, "@") == "other"',
    expected: 'no-match',
  },
  {
    name: 'String.stringSwitch matching (substring containment, not equality)',
    expression: 'String.stringSwitch(user.department, "Other", "Eng", "yes") == "yes"',
    expected: 'match',
  },
  {
    name: 'String.stringSwitch non-matching (no key contained, falls through to default)',
    expression: 'String.stringSwitch(user.department, "Other", "Sales", "yes") == "yes"',
    expected: 'no-match',
  },
  {
    name: 'String.stringSwitch falls through to the required default',
    expression: 'String.stringSwitch(user.department, "Other", "Sales", "yes") == "Other"',
    expected: 'match',
  },
  {
    name: 'String.stringSwitch picks the first pair listed, not the first occurring',
    expression:
      'String.stringSwitch(user.department, "Other", "Eng", "first", "Engineering", "second") == "first"',
    expected: 'match',
  },
  {
    name: 'String.stringSwitch rejects a lone trailing key as fn-arity',
    expression: 'String.stringSwitch(user.department, "Other", "Eng")',
    expected: 'unevaluable',
  },
  {
    name: 'Arrays.contains matching',
    expression: 'Arrays.contains(user.roles, "admin")',
    expected: 'match',
  },
  {
    name: 'Arrays.contains non-matching',
    expression: 'Arrays.contains(user.roles, "auditor")',
    expected: 'no-match',
  },
  {
    name: 'Arrays.contains does not coerce its needle',
    expression: 'Arrays.contains(user.roles, 1)',
    expected: 'no-match',
  },
  {
    // ADR 0039, test 22b: an attribute's text is a one-item list.
    name: 'Arrays.contains matches over a text attribute',
    expression: 'Arrays.contains(user.department, "Engineering")',
    expected: 'match',
  },
  {
    name: 'Arrays.contains misses over a text attribute, converted or not',
    expression: 'Arrays.contains(user.department, "Sales")',
    expected: 'no-match',
  },
  {
    name: 'Arrays.contains gives up on a number as its list',
    expression: 'Arrays.contains(user.headcount, 3)',
    expected: 'unevaluable',
  },
  {
    name: 'Arrays.add matching',
    expression: 'Arrays.contains(Arrays.add(user.roles, "ops"), "ops")',
    expected: 'match',
  },
  {
    name: 'Arrays.add non-matching',
    expression: 'Arrays.size(Arrays.add(user.roles, "ops")) == 2',
    expected: 'no-match',
  },
  {
    name: 'Arrays.flatten matching',
    expression: 'Arrays.contains(Arrays.flatten(user.roles, {"ops"}), "ops")',
    expected: 'match',
  },
  {
    name: 'Arrays.flatten non-matching',
    expression: 'Arrays.size(Arrays.flatten(user.roles, {"ops"})) == 2',
    expected: 'no-match',
  },
  { name: 'Arrays.size matching', expression: 'Arrays.size(user.roles) == 2', expected: 'match' },
  {
    name: 'Arrays.size non-matching',
    expression: 'Arrays.size(user.roles) == 3',
    expected: 'no-match',
  },
  {
    name: 'Arrays.isEmpty matching',
    expression: 'Arrays.isEmpty(user.roles) == false',
    expected: 'match',
  },
  {
    name: 'Arrays.isEmpty non-matching',
    expression: 'Arrays.isEmpty(user.roles) == true',
    expected: 'no-match',
  },
  {
    name: 'Arrays.toCsvString matching',
    expression: 'Arrays.toCsvString(user.roles) == "admin,dev"',
    expected: 'match',
  },
  {
    name: 'Arrays.toCsvString non-matching',
    expression: 'Arrays.toCsvString(user.roles) == "admin;dev"',
    expected: 'no-match',
  },
  {
    name: 'Arrays.get matching',
    expression: 'Arrays.get(user.roles, 1) == "dev"',
    expected: 'match',
  },
  {
    name: 'Arrays.get non-matching',
    expression: 'Arrays.get(user.roles, 0) == "dev"',
    expected: 'no-match',
  },
  {
    name: 'String.append matching',
    expression: 'String.append(user.firstName, " Lovelace") == "Ada Lovelace"',
    expected: 'match',
  },
  {
    name: 'String.append non-matching',
    expression: 'String.append(user.firstName, " Lovelace") == "Ada"',
    expected: 'no-match',
  },

  // --- rejection reason: too-long -------------------------------------------
  {
    name: 'reason too-long: one character over MAX_EXPRESSION_LENGTH',
    expression: paddedExpression(MAX_EXPRESSION_LENGTH + 1),
    expected: 'unevaluable',
  },
  {
    name: 'reason too-long: exactly MAX_EXPRESSION_LENGTH still parses',
    expression: paddedExpression(MAX_EXPRESSION_LENGTH),
    expected: 'no-match',
  },

  // --- rejection reason: parse-error ----------------------------------------
  {
    name: 'reason parse-error: dangling operator',
    expression: 'user.department ==',
    expected: 'unevaluable',
  },
  {
    name: 'reason parse-error: unbalanced parenthesis',
    expression: '(user.department == "Engineering"',
    expected: 'unevaluable',
  },
  {
    name: 'reason parse-error: a regex literal never reaches the walk (jsep has no regex in core)',
    expression: 'user.email == /example/',
    expected: 'unevaluable',
  },
  { name: 'reason parse-error: empty string', expression: '', expected: 'unevaluable' },
  { name: 'reason parse-error: whitespace only', expression: '   ', expected: 'unevaluable' },

  // --- rejection reason: unsupported-operator -------------------------------
  {
    name: 'reason unsupported-operator: modulo',
    expression: 'user.headcount % 2 == 0',
    expected: 'unevaluable',
  },
  {
    name: 'reason unsupported-operator: subtraction',
    expression: 'user.department - "x" == "Engineeringx"',
    expected: 'unevaluable',
  },

  // --- string concatenation with + ------------------------------------------
  {
    name: 'concatenation of two strings, matching',
    expression: 'user.department + "x" == "Engineeringx"',
    expected: 'match',
  },
  {
    name: 'concatenation with a space between two names, matching',
    expression: 'user.firstName + " " + user.lastName == "Ada Lovelace"',
    expected: 'match',
  },
  {
    name: 'concatenation of two names with no space, non-matching',
    expression: 'user.firstName + user.lastName == "Ada Lovelace"',
    expected: 'no-match',
  },
  {
    name: 'reason concat-non-string: a number operand',
    expression: 'user.headcount + "x" == "42x"',
    expected: 'unevaluable',
  },
  {
    // ADR 0039, test 35: a missing value joined to text is not empty text.
    name: 'a null operand joined to text does not equal the text alone',
    expression: 'user.andy + "x" == "x"',
    expected: 'no-match',
  },
  {
    name: 'a boolean joined to text renders as Java does',
    expression: 'user.isContractor + "x" == "truex"',
    expected: 'match',
  },
  {
    name: 'reason concat-non-string: a list operand',
    expression: 'user.roles + "x" == "admin,devx"',
    expected: 'unevaluable',
  },
  {
    name: 'reason unsupported-operator: unary minus is not "!"',
    expression: '-user.headcount == -42',
    expected: 'unevaluable',
  },

  // --- rejection reason: group-membership-fn --------------------------------
  {
    name: 'reason group-membership-fn: isMemberOfGroup',
    expression: 'isMemberOfGroup("00gFAKE0000000000000")',
    expected: 'unevaluable',
  },
  {
    name: 'reason group-membership-fn: isMemberOfGroupName',
    expression: 'isMemberOfGroupName("Engineering")',
    expected: 'unevaluable',
  },
  {
    name: 'reason group-membership-fn: isMemberOfAnyGroup',
    expression: 'isMemberOfAnyGroup("00gFAKE0000000000000", "00gFAKE1111111111111")',
    expected: 'unevaluable',
  },
  {
    name: 'reason group-membership-fn: isMemberOfAnyGroupName',
    expression: 'isMemberOfAnyGroupName("Engineering", "Sales")',
    expected: 'unevaluable',
  },
  {
    name: 'reason group-membership-fn: isMemberOfGroupNameStartsWith',
    expression: 'isMemberOfGroupNameStartsWith("Eng")',
    expected: 'unevaluable',
  },
  {
    name: 'reason group-membership-fn: isMemberOfGroupNameContains',
    expression: 'isMemberOfGroupNameContains("ngin")',
    expected: 'unevaluable',
  },
  {
    name: 'reason group-membership-fn: isMemberOfGroupNameRegex',
    expression: 'isMemberOfGroupNameRegex("^Eng")',
    expected: 'unevaluable',
  },
  {
    name: 'a group-membership call poisons the whole expression, even beside a satisfied clause',
    expression: 'isMemberOfGroup("00gFAKE0000000000000") || user.department == "Engineering"',
    expected: 'unevaluable',
  },
  {
    name: 'a group-membership call poisons the whole expression, even beside an unsatisfied clause',
    expression: 'isMemberOfGroup("00gFAKE0000000000000") && user.department == "Sales"',
    expected: 'unevaluable',
  },

  // --- rejection reason: unknown-fn -----------------------------------------
  {
    // A plain target reads the same as text and as a regular expression.
    name: 'String.replaceFirst with a plain target',
    expression: 'String.replaceFirst(user.email, "user", "x") == "x@example.com"',
    expected: 'match',
  },
  {
    name: 'String.replaceFirst with a plain target, non-matching',
    expression: 'String.replaceFirst(user.email, "user", "x") == "user@example.com"',
    expected: 'no-match',
  },
  {
    name: 'reason unknown-fn: String function outside the allow-list',
    expression: 'String.reverse(user.email) == "x"',
    expected: 'unevaluable',
  },
  {
    // `Arrays.remove` returns a collection and is not implemented.
    name: 'reason unknown-fn: an Arrays helper outside the allow-list',
    expression: 'Arrays.contains(Arrays.remove(user.roles, "dev"), "admin")',
    expected: 'unevaluable',
  },
  {
    name: 'reason unknown-fn: bare unknown identifier callee',
    expression: 'now() == "x"',
    expected: 'unevaluable',
  },
  {
    name: 'reason unknown-fn: callee shape that has no fully-qualified name',
    expression: 'user.a.b("x") == 1',
    expected: 'unevaluable',
  },

  // --- rejection reason: fn-arity -------------------------------------------
  {
    name: 'reason fn-arity: too few arguments',
    expression: 'String.startsWith(user.firstName)',
    expected: 'unevaluable',
  },
  {
    name: 'reason fn-arity: too many arguments',
    expression: 'String.len(user.firstName, "extra") == 3',
    expected: 'unevaluable',
  },

  // --- rejection reason: unsupported node / reference ------------------------
  {
    name: 'unsupported reference: app context',
    expression: 'app.id == "0oaFAKE"',
    expected: 'unevaluable',
  },
  {
    name: 'unsupported reference: session context',
    expression: 'session.amr == "pwd"',
    expected: 'unevaluable',
  },
  {
    // A non-literal computed key stays unsupported; a string-literal key now
    // resolves through the identical `user.<attribute>` lookup — see the
    // "computed member access" rows below.
    name: 'unsupported reference: non-literal computed member access',
    expression: 'user[user.department] == "Engineering"',
    expected: 'unevaluable',
  },
  {
    name: 'unsupported reference: nested member access',
    expression: 'user.profile.department == "Engineering"',
    expected: 'unevaluable',
  },
  {
    name: 'reason unsupported-node: bare identifier',
    expression: 'department == "Engineering"',
    expected: 'unevaluable',
  },
  {
    name: 'reason unsupported-node: this expression',
    expression: 'this.department == "Engineering"',
    expected: 'unevaluable',
  },
  {
    name: 'reason unsupported-node: array literal',
    expression: 'user.department == ["Engineering"]',
    expected: 'unevaluable',
  },
  // --- conditional expressions (`test ? consequent : alternate`) -------------
  // These rows read `unevaluable` until the evaluator learned the node type:
  // jsep always parsed a ternary, and both walks declined it as
  // `unsupported-node`.
  {
    name: 'conditional: a true test takes the consequent',
    expression: 'user.isContractor ? true : false',
    expected: 'match',
  },
  {
    name: 'conditional: a false test takes the alternate',
    expression: 'user.department == "Sales" ? true : false',
    expected: 'no-match',
  },
  {
    name: 'conditional producing a value, compared',
    expression: '(user.department == "Engineering" ? "Eng" : "Other") == "Eng"',
    expected: 'match',
  },
  {
    name: 'conditional whose chosen branch does not resolve',
    expression: `user.isContractor ? ${UNRESOLVED_CLAUSE} : true`,
    expected: 'unevaluable',
  },
  {
    name: 'conditional whose UNCHOSEN branch does not resolve still answers',
    expression: `user.isContractor ? true : ${UNRESOLVED_CLAUSE}`,
    expected: 'match',
  },
  {
    name: 'conditional with a test Okta may stop on and identical branches stays unevaluable',
    expression: `(${UNRESOLVED_CLAUSE} ? "X" : "X") == "X"`,
    expected: 'unevaluable',
  },
  {
    name: 'conditional with an unknown test and identical branches resolves',
    expression: `(${UNKNOWN_VALUE_CLAUSE} ? "X" : "X") == "X"`,
    expected: 'match',
  },
  {
    name: 'conditional with an unresolved test and differing branches stays unevaluable',
    expression: `(${UNRESOLVED_CLAUSE} ? "X" : "Y") == "X"`,
    expected: 'unevaluable',
  },
  {
    name: 'conditional with an unsupported branch stays unevaluable',
    expression: 'user.isContractor ? true : department',
    expected: 'unevaluable',
  },
  {
    name: 'reason unsupported-node: compound (two expressions, no operator)',
    expression: 'user.department == "Engineering" user.city == "San Francisco"',
    expected: 'unevaluable',
  },
  {
    name: 'no code execution: a prototype-walking expression is merely unevaluable',
    expression: 'user.constructor.constructor("return 1")()',
    expected: 'unevaluable',
  },

  // --- gate-passing expressions that still do not reduce to a boolean --------
  {
    name: 'does not reduce to a boolean: bare attribute read',
    expression: 'user.department',
    expected: 'unevaluable',
  },
  {
    name: 'does not reduce to a boolean: bare string literal',
    expression: '"Engineering"',
    expected: 'unevaluable',
  },
  {
    name: 'does not reduce to a boolean: allow-listed call returning a string',
    expression: 'String.toUpperCase(user.department)',
    expected: 'unevaluable',
  },
  {
    name: 'does not reduce to a boolean: allow-listed call returning a number',
    expression: 'String.len(user.firstName)',
    expected: 'unevaluable',
  },
  {
    name: 'a bare boolean literal DOES reduce to a boolean',
    expression: 'true',
    expected: 'match',
  },
  {
    name: 'a bare false literal reduces to no-match',
    expression: 'false',
    expected: 'no-match',
  },

  // --- unary minus on a numeric literal ---------------------------------------
  {
    name: 'unary minus on a numeric literal, matching',
    expression: 'user.floor == -1',
    expected: 'match',
  },
  {
    name: 'unary minus on a numeric literal, non-matching',
    expression: 'user.floor == -2',
    expected: 'no-match',
  },
  {
    name: 'unary minus on a fractional literal',
    expression: 'user.headcount >= -0.5',
    expected: 'match',
  },
  {
    name: 'unary minus on a non-literal operand stays unevaluable',
    expression: 'user.headcount == -user.floor',
    expected: 'unevaluable',
  },

  // --- computed member access with a string-literal key ----------------------
  {
    name: 'computed member access, matching',
    expression: 'user["cost center"] == "CC-9"',
    expected: 'match',
  },
  {
    name: 'computed member access, non-matching',
    expression: 'user["cost center"] == "CC-1"',
    expected: 'no-match',
  },
  {
    name: 'computed member access, attribute the profile does not carry',
    expression: 'user["cost centre"] == "CC-9"',
    expected: 'no-match',
  },
  {
    name: 'computed member access with a non-literal key stays unevaluable',
    expression: 'user[user.department] == "Engineering"',
    expected: 'unevaluable',
  },
];

describe('ruleEvaluator parity — tryEvaluateRuleExpression outcome table', () => {
  it.each(OUTCOME_CASES)('$name', ({ expression, expected }) => {
    expect(tryEvaluateRuleExpression(expression, user)).toBe(expected);
  });

  it('never answers no-match for an expression the gate rejects', () => {
    const gateRejected = OUTCOME_CASES.filter((c) => !gateAccepts(c.expression));
    expect(gateRejected.length).toBeGreaterThan(0);
    for (const { name, expression } of gateRejected) {
      expect(tryEvaluateRuleExpression(expression, user), name).toBe('unevaluable');
    }
  });

  it('only ever answers match/no-match for expressions the gate accepts', () => {
    for (const { name, expression, expected } of OUTCOME_CASES) {
      if (expected === 'unevaluable') continue;
      expect(gateAccepts(expression), name).toBe(true);
    }
  });

  it('covers every SUPPORTED_FUNCTIONS entry with a match and a no-match row', () => {
    // A function Okta refuses at save never answers (ADR 0039).
    for (const fnName of [...SUPPORTED_FUNCTIONS.keys()].filter((n) => !REFUSED_FUNCTIONS.has(n))) {
      const rows = OUTCOME_CASES.filter((c) => c.expression.includes(`${fnName}(`));
      expect(
        rows.some((c) => c.expected === 'match'),
        fnName,
      ).toBe(true);
      expect(
        rows.some((c) => c.expected === 'no-match'),
        fnName,
      ).toBe(true);
    }
  });

  it('covers every GROUP_MEMBERSHIP_FUNCTIONS entry', () => {
    for (const fnName of GROUP_MEMBERSHIP_FUNCTIONS) {
      expect(
        OUTCOME_CASES.some((c) => c.expression.includes(`${fnName}(`)),
        fnName,
      ).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Table 2 — gateAccepts(expression)
// ---------------------------------------------------------------------------

const GATE_CASES: readonly GateCase[] = [
  // --- accepted -------------------------------------------------------------
  {
    name: 'accepts a simple equality',
    expression: 'user.department == "Engineering"',
    expected: true,
  },
  { name: 'refuses ===', expression: 'user.department === "Engineering"', expected: false },
  { name: 'accepts !=', expression: 'user.department != "Sales"', expected: true },
  { name: 'refuses !==', expression: 'user.department !== "Sales"', expected: false },
  {
    name: 'accepts the eq word form',
    expression: 'user.department eq "Engineering"',
    expected: true,
  },
  { name: 'accepts the ne word form', expression: 'user.department ne "Sales"', expected: true },
  {
    name: 'accepts the and word form',
    expression: 'user.a eq "x" and user.b eq "y"',
    expected: true,
  },
  {
    name: 'accepts the AND word form',
    expression: 'user.a eq "x" AND user.b eq "y"',
    expected: true,
  },
  {
    name: 'accepts the or word form',
    expression: 'user.a eq "x" or user.b ne "y"',
    expected: true,
  },
  {
    name: 'accepts the OR word form',
    expression: 'user.a eq "x" OR user.b ne "y"',
    expected: true,
  },
  { name: 'accepts &&', expression: 'user.a == "x" && user.b == "y"', expected: true },
  { name: 'accepts ||', expression: 'user.a == "x" || user.b == "y"', expected: true },
  {
    name: 'accepts numeric ordering operators',
    expression: 'user.headcount >= 10',
    expected: true,
  },
  {
    name: 'accepts numeric ordering on non-numbers (the gate does not type-check)',
    expression: UNRESOLVED_CLAUSE,
    expected: true,
  },
  { name: 'accepts a "!" negation', expression: '!(user.department == "Sales")', expected: true },
  {
    name: 'accepts parentheses',
    expression: '(user.a == "x" || user.b == "y") && user.c == "z"',
    expected: true,
  },
  { name: 'accepts a null literal', expression: 'user.division == null', expected: true },
  { name: 'accepts a boolean literal', expression: 'user.isContractor == true', expected: true },
  { name: 'accepts a numeric literal', expression: 'user.headcount == 42', expected: true },
  {
    name: 'accepts String.toUpperCase',
    expression: 'String.toUpperCase(user.a) == "X"',
    expected: true,
  },
  {
    name: 'accepts String.toLowerCase',
    expression: 'String.toLowerCase(user.a) == "x"',
    expected: true,
  },
  { name: 'accepts String.len', expression: 'String.len(user.a) == 3', expected: true },
  {
    name: 'accepts String.stringContains',
    expression: 'String.stringContains(user.email, "@example.com")',
    expected: true,
  },
  {
    name: 'accepts String.startsWith',
    expression: 'String.startsWith(user.a, "x")',
    expected: true,
  },
  // ADR 0039, test 26.
  {
    name: 'rejects String.endsWith, which Okta refuses at save',
    expression: 'String.endsWith(user.a, "x")',
    expected: false,
  },
  {
    name: 'accepts String.append',
    expression: 'String.append(user.a, "x") == "yx"',
    expected: true,
  },
  {
    name: 'accepts an expression at exactly MAX_EXPRESSION_LENGTH',
    expression: paddedExpression(MAX_EXPRESSION_LENGTH),
    expected: true,
  },
  // The gate answers "is every node allow-listed", NOT "does this decide to a
  // boolean" — these three are accepted here yet still `unevaluable` above.
  {
    name: 'accepts a bare attribute read (gate is not a boolean check)',
    expression: 'user.department',
    expected: true,
  },
  {
    name: 'accepts a bare string literal (gate is not a boolean check)',
    expression: '"Engineering"',
    expected: true,
  },
  {
    name: 'accepts a string-returning call (gate is not a boolean check)',
    expression: 'String.toUpperCase(user.department)',
    expected: true,
  },

  // --- rejected -------------------------------------------------------------
  { name: 'rejects an empty expression', expression: '', expected: false },
  { name: 'rejects a whitespace-only expression', expression: '   ', expected: false },
  {
    name: 'rejects an expression one character over MAX_EXPRESSION_LENGTH',
    expression: paddedExpression(MAX_EXPRESSION_LENGTH + 1),
    expected: false,
  },
  { name: 'rejects a dangling operator', expression: 'user.department ==', expected: false },
  {
    name: 'rejects an unbalanced parenthesis',
    expression: '(user.department == "x"',
    expected: false,
  },
  {
    name: 'rejects a regex literal (unparseable in jsep core)',
    expression: 'user.email == /example/',
    expected: false,
  },
  { name: 'rejects modulo', expression: 'user.headcount % 2 == 0', expected: false },
  {
    name: 'rejects subtraction',
    expression: 'user.department - "x" == "y"',
    expected: false,
  },
  {
    name: 'accepts string concatenation (whether both sides are strings is an evaluation question)',
    expression: 'user.department + "x" == "y"',
    expected: true,
  },
  {
    // Rejected because the LEFT operand, `-user.headcount`, is a unary minus on
    // a non-literal — not because of the right operand, which is now accepted
    // on its own (see the next row).
    name: 'rejects a unary minus applied to a non-literal',
    expression: '-user.headcount == -42',
    expected: false,
  },
  {
    name: 'accepts a unary minus applied to a numeric literal',
    expression: 'user.headcount == -42',
    expected: true,
  },
  {
    name: 'rejects isMemberOfGroup',
    expression: 'isMemberOfGroup("00gFAKE0000000000000")',
    expected: false,
  },
  {
    name: 'rejects isMemberOfGroupName',
    expression: 'isMemberOfGroupName("Engineering")',
    expected: false,
  },
  {
    name: 'rejects isMemberOfAnyGroup',
    expression: 'isMemberOfAnyGroup("00gFAKE0000000000000", "00gFAKE1111111111111")',
    expected: false,
  },
  {
    name: 'rejects isMemberOfAnyGroupName',
    expression: 'isMemberOfAnyGroupName("Engineering", "Sales")',
    expected: false,
  },
  {
    name: 'rejects isMemberOfGroupNameStartsWith',
    expression: 'isMemberOfGroupNameStartsWith("Eng")',
    expected: false,
  },
  {
    name: 'rejects isMemberOfGroupNameContains',
    expression: 'isMemberOfGroupNameContains("ngin")',
    expected: false,
  },
  {
    name: 'rejects isMemberOfGroupNameRegex',
    expression: 'isMemberOfGroupNameRegex("^Eng")',
    expected: false,
  },
  {
    name: 'rejects a whole expression containing one group-membership call',
    expression: 'isMemberOfGroup("00gFAKE0000000000000") || user.department == "Engineering"',
    expected: false,
  },
  {
    name: 'rejects an unknown String function',
    expression: 'String.reverse(user.email) == "x"',
    expected: false,
  },
  {
    name: 'rejects an Arrays helper outside the allow-list',
    expression: 'Arrays.contains(Arrays.remove(user.roles, "dev"), "admin")',
    expected: false,
  },
  {
    name: 'accepts String.replaceFirst and Arrays.flatten',
    expression: 'Arrays.contains(Arrays.flatten(user.roles), String.replaceFirst("x", "x", "y"))',
    expected: true,
  },
  {
    name: 'accepts the Arrays helpers that are implemented',
    expression: 'Arrays.contains(user.roles, "admin")',
    expected: true,
  },
  { name: 'rejects a bare unknown callee', expression: 'now() == "x"', expected: false },
  {
    name: 'rejects a callee with no fully-qualified name',
    expression: 'user.a.b("x") == 1',
    expected: false,
  },
  {
    name: 'rejects too few arguments',
    expression: 'String.startsWith(user.firstName)',
    expected: false,
  },
  {
    name: 'rejects too many arguments',
    expression: 'String.len(user.firstName, "extra") == 3',
    expected: false,
  },
  { name: 'rejects app context', expression: 'app.id == "0oaFAKE"', expected: false },
  { name: 'rejects session context', expression: 'session.amr == "pwd"', expected: false },
  {
    // A string-literal computed key is now on the allow-list — see the
    // "computed member access" rows below. Only a non-literal key is rejected.
    name: 'rejects a non-literal computed member access',
    expression: 'user[user.department] == "Engineering"',
    expected: false,
  },
  {
    name: 'accepts computed member access with a string-literal key',
    expression: 'user["department"] == "Engineering"',
    expected: true,
  },
  {
    name: 'rejects nested member access',
    expression: 'user.profile.department == "x"',
    expected: false,
  },
  { name: 'rejects a bare identifier', expression: 'department == "Engineering"', expected: false },
  {
    name: 'rejects a this expression',
    expression: 'this.department == "Engineering"',
    expected: false,
  },
  {
    name: 'rejects an array literal',
    expression: 'user.department == ["Engineering"]',
    expected: false,
  },
  {
    name: 'accepts a conditional expression whose three parts are all supported',
    expression: 'user.isContractor ? true : false',
    expected: true,
  },
  {
    name: 'accepts a nested conditional',
    expression: 'user.isContractor ? (user.department == "Engineering" ? "a" : "b") : "c"',
    expected: true,
  },
  {
    name: 'rejects a conditional with an unsupported test',
    expression: '["a"] ? "a" : "b"',
    expected: false,
  },
  {
    name: 'rejects a conditional with an unsupported consequent',
    expression: 'user.isContractor ? department : "b"',
    expected: false,
  },
  {
    name: 'rejects a conditional with an unsupported alternate',
    expression: 'user.isContractor ? "a" : this.department',
    expected: false,
  },
  {
    name: 'rejects a compound (two expressions, no operator)',
    expression: 'user.a == "x" user.b == "y"',
    expected: false,
  },
  {
    name: 'rejects a prototype-walking expression',
    expression: 'user.constructor.constructor("return 1")()',
    expected: false,
  },
];

describe('ruleEvaluator parity — grammar gate table', () => {
  it.each(GATE_CASES)('$name', ({ expression, expected }) => {
    expect(gateAccepts(expression)).toBe(expected);
  });

  it('is a pure predicate: repeated calls agree (parse memoisation must not drift)', () => {
    for (const { name, expression, expected } of GATE_CASES) {
      expect(gateAccepts(expression), name).toBe(expected);
      expect(gateAccepts(expression), name).toBe(expected);
    }
  });

  it('every rejected expression is unevaluable through the gated API', () => {
    for (const { name, expression, expected } of GATE_CASES) {
      if (expected) continue;
      expect(tryEvaluateRuleExpression(expression, user), name).toBe('unevaluable');
    }
  });
});

// ---------------------------------------------------------------------------
// Table 3 — the regex membership function, with a group context.
//
// The tables above evaluate every row WITHOUT a group list, where all seven
// `isMemberOf*` calls are `group-membership-fn`. `isMemberOfGroupNameRegex` is
// the one whose with-context answer can itself be a decline, so it gets its own
// table: gate and outcome are pinned together, both ways round.
// ---------------------------------------------------------------------------

/** The user's complete membership set, as the group-context option requires. */
const CONTEXT_GROUPS = [
  { id: '00gFAKE0000000000000', name: 'SecOps-Alpha' },
  { id: '00gFAKE1111111111111', name: 'Engineering' },
];

interface RegexCase {
  readonly name: string;
  readonly expression: string;
  /** Outcome with `CONTEXT_GROUPS` supplied. */
  readonly expected: RuleMatchOutcome;
  /**
   * Whether the grammar gate accepts it once a group context exists. `true` for
   * every well-formed call, including the ones whose *pattern* the engine
   * declines: which tenant patterns are runnable is not a grammar question.
   */
  readonly gated?: false;
}

const REGEX_CASES: readonly RegexCase[] = [
  {
    name: 'full-match against one of the names',
    expression: 'isMemberOfGroupNameRegex("^SecOps-.*")',
    expected: 'match',
  },
  {
    name: 'a regex escape in the rule text reaches the pattern intact',
    expression: 'isMemberOfGroupNameRegex("SecOps-\\w+")',
    expected: 'match',
  },
  {
    name: 'a substring match is not a match (Java matches() semantics)',
    expression: 'isMemberOfGroupNameRegex("SecOps")',
    expected: 'no-match',
  },
  {
    name: 'no name satisfies the pattern',
    expression: 'isMemberOfGroupNameRegex("^Finance-[0-9]+")',
    expected: 'no-match',
  },
  {
    name: 'alternation and character classes are inside the subset',
    expression: 'isMemberOfGroupNameRegex("(SecOps|NetOps)-[A-Za-z]+")',
    expected: 'match',
  },
  {
    name: 'negated, answering the other way round',
    expression: '!isMemberOfGroupNameRegex("^SecOps-.*")',
    expected: 'no-match',
  },
  {
    name: 'beside a clause that resolves, the conjunction resolves',
    expression: 'user.department == "Engineering" && isMemberOfGroupNameRegex("^SecOps-.*")',
    expected: 'match',
  },
  {
    name: 'lookahead is declined, not approximated',
    expression: 'isMemberOfGroupNameRegex("(?=Sec)SecOps-.*")',
    expected: 'unevaluable',
  },
  {
    name: 'a backreference is declined',
    // `\1` in the rule text: Okta reads a backslash in a string literally,
    // so the pattern holds a backreference. `\\1` would be a literal backslash.
    expression: 'isMemberOfGroupNameRegex("(Sec)\\1")',
    expected: 'unevaluable',
  },
  {
    name: 'bounded repetition is answered',
    expression: 'isMemberOfGroupNameRegex("Se{1,3}cOps-.*")',
    expected: 'match',
  },
  {
    name: 'bounded repetition that no name meets',
    expression: 'isMemberOfGroupNameRegex("Sec{2,4}Ops")',
    expected: 'no-match',
  },
  {
    name: 'a lazy bounded repetition is declined',
    expression: 'isMemberOfGroupNameRegex("Sec{2,4}?Ops")',
    expected: 'unevaluable',
  },
  {
    name: 'a malformed pattern is declined',
    expression: 'isMemberOfGroupNameRegex("SecOps-(")',
    expected: 'unevaluable',
  },
  {
    name: 'a declined pattern poisons its conjunction rather than answering false',
    expression: 'user.department == "Engineering" && isMemberOfGroupNameRegex("(?=Sec)")',
    expected: 'unevaluable',
  },
  {
    name: 'wrong arity — not variadic, unlike the `…Any…` forms',
    expression: 'isMemberOfGroupNameRegex("^SecOps-.*", "^NetOps-.*")',
    expected: 'unevaluable',
    gated: false,
  },
];

describe('ruleEvaluator parity — isMemberOfGroupNameRegex with a group context', () => {
  it.each(REGEX_CASES)('$name', ({ expression, expected }) => {
    expect(tryEvaluateRuleExpression(expression, user, CONTEXT_GROUPS)).toBe(expected);
  });

  it('is unevaluable for every row without a group context', () => {
    for (const { name, expression } of REGEX_CASES) {
      expect(tryEvaluateRuleExpression(expression, user), name).toBe('unevaluable');
    }
  });

  it('agrees with the grammar gate: the gate needs the context, and never accepts what answers unevaluable for a grammar reason', () => {
    for (const { name, expression, gated } of REGEX_CASES) {
      const parsed = parseRuleExpression(expression);
      expect(parsed.ok, name).toBe(true);
      if (!parsed.ok) continue;
      // Without the context: rejected, exactly like its six siblings.
      const ungated = checkRuleNodeSupport(parsed.ast);
      expect(ungated.supported, name).toBe(false);
      if (!ungated.supported) {
        // The missing list is reported before the arity is looked at, so every
        // row — the mis-arity one included — reads the same without a context.
        expect(ungated.reasonCode, name).toBe('group-membership-fn');
      }
      // With it: the gate is a grammar question, so it accepts every well-formed
      // row — a pattern outside the engine's subset is declined by the
      // evaluation walk, not by the gate.
      expect(checkRuleNodeSupport(parsed.ast, { hasGroupContext: true }).supported, name).toBe(
        gated ?? true,
      );
    }
  });

  it('never answers match or no-match for a row the gate rejects', () => {
    for (const { name, expression, expected } of REGEX_CASES) {
      const parsed = parseRuleExpression(expression);
      if (!parsed.ok) continue;
      if (checkRuleNodeSupport(parsed.ast, { hasGroupContext: true }).supported) continue;
      expect(expected, name).toBe('unevaluable');
    }
  });
});

describe('ruleEvaluator parity — determinism', () => {
  it('returns the same outcome on repeated evaluation of every table row', () => {
    for (const { name, expression, expected } of OUTCOME_CASES) {
      expect(tryEvaluateRuleExpression(expression, user), name).toBe(expected);
      expect(tryEvaluateRuleExpression(expression, user), name).toBe(expected);
    }
  });
});
