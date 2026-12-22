/**
 * Tests for a missing value handed to a function or operator whose behaviour on `null`
 * Okta does not document: the walk reads it as "false, or the whole rule stops" (or "an
 * unknown value, or a stop"), keeps a verdict where the readings agree, and withholds with
 * `may-throw` where they differ. `!` over `null` reads the same way (ADR 0037).
 */
import { describe, expect, it } from 'vitest';
import {
  evaluateRuleNode,
  parseRuleExpression,
  tryEvaluateRuleExpression,
  tryEvaluateRuleExpressionDetailed,
  type RuleGroupContext,
  type RuleMatchResult,
} from './ruleEvaluator';
import type { OktaUser } from './types';

/** A user in Sales with no country code, no title and no contractor flag. */
const user = {
  id: '00uFAKE0000000000000',
  status: 'ACTIVE',
  profile: {
    login: 'user@example.com',
    department: 'Sales',
    roles: ['admin', 'dev'],
    notes: null,
  },
} as unknown as OktaUser;

const groups: RuleGroupContext = [{ id: '00gFAKE0000000000001', name: 'Sales Team' }];

const MAY_THROW: RuleMatchResult = { outcome: 'unevaluable', reasonCode: 'may-throw' };

const evaluate = (expression: string) =>
  tryEvaluateRuleExpressionDetailed(expression, user, groups);

describe('a String function over a missing value (A2)', () => {
  it.each([
    [
      'a transform under an || whose other side is true',
      'String.toLowerCase(user.countryCode) == "us" || user.department == "Sales"',
      MAY_THROW,
    ],
    [
      'the true side first stops the walk before the transform',
      'user.department == "Sales" || String.toLowerCase(user.countryCode) == "us"',
      { outcome: 'match' },
    ],
    [
      'an && whose other side is false: both readings are no-match',
      'String.toLowerCase(user.countryCode) == "us" && user.department == "Engineering"',
      { outcome: 'no-match' },
    ],
    [
      'the same && under a negation',
      '!(String.toLowerCase(user.countryCode) == "us" && user.department == "Engineering")',
      MAY_THROW,
    ],
    // String.len of a missing value is 0 (ADR 0039, tests 2 and 3).
    [
      'a ternary whose branches agree',
      'String.len(user.countryCode) > 3 ? true : true',
      { outcome: 'match' },
    ],
    [
      'the transform alone: null, empty text and a stop all miss',
      'String.toLowerCase(user.countryCode) == "us"',
      { outcome: 'no-match' },
    ],
  ] as const)('%s', (_name, expression, expected) => {
    expect(evaluate(expression)).toEqual(expected);
  });
});

describe('a String predicate over a missing value (A3)', () => {
  it.each([
    ['the positive form', 'String.stringContains(user.title, "Intern")', { outcome: 'no-match' }],
    // stringContains neither stopped nor gave null (ADR 0039, test 4).
    ['the negated contains', '!String.stringContains(user.title, "Intern")', { outcome: 'match' }],
    ['the negated prefix', '!String.startsWith(user.title, "In")', MAY_THROW],
    // Okta refuses String.endsWith at save (ADR 0039, test 26).
    [
      'the negated suffix',
      '!String.endsWith(user.title, "rn")',
      { outcome: 'unevaluable', reasonCode: 'refused-function', functionName: 'String.endsWith' },
    ],
    [
      'under an || whose other side is true',
      'String.startsWith(user.title, "In") || user.department == "Sales"',
      MAY_THROW,
    ],
    [
      'under an && with a true side',
      'String.stringContains(user.title, "Intern") && user.department == "Sales"',
      { outcome: 'no-match' },
    ],
  ] as const)('%s', (_name, expression, expected) => {
    expect(evaluate(expression)).toEqual(expected);
  });

  it('reports the clause on its own as false or a stop, never as a plain false', () => {
    // startsWith, not stringContains: only the latter was seen (ADR 0039, test 4).
    const parsed = parseRuleExpression('String.startsWith(user.title, "In")');
    if (!parsed.ok) throw new Error('fixture does not parse');
    expect(evaluateRuleNode(parsed.ast, { user })).toEqual({
      resolved: true,
      value: false,
      orStops: true,
    });
  });
});

describe('every other operator whose null behaviour Okta does not document', () => {
  it.each([
    ['joining with +', 'user.countryCode + "x" == "x" || user.department == "Sales"'],
    ['Arrays.contains over nothing', 'Arrays.contains(user.missingList, "a") || true'],
    ['Arrays.contains looking for nothing', '!Arrays.contains(user.roles, user.countryCode)'],
    ['a group function given nothing', 'isMemberOfGroup(user.countryCode) || true'],
    // `missing > "A"` was not seen; test 37 (`missing > "M"`) left false or a stop.
    ['ordering a missing value above', 'user.countryCode > "A" || user.department == "Sales"'],
  ])('withholds %s where the readings differ', (_name, expression) => {
    expect(evaluate(expression)).toEqual(MAY_THROW);
  });

  // Settled by a live org (ADR 0039): a value orders above a missing one, whether that is
  // read as lowest or as empty text (tests 5, 37), an index into a missing list stops (34),
  // and a missing flag as a truth operand stops (6).
  it.each([
    [
      'ordering against a null literal',
      'user.department > null || user.department == "Sales"',
      'match',
    ],
    [
      'an index into nothing',
      'user.missingList[0] == "a" || user.department == "Sales"',
      'no-match',
    ],
    ['an || over a missing flag', 'user.isContractor || user.department == "Sales"', 'no-match'],
    ['a ternary test over a missing flag', 'user.isContractor ? false : true', 'no-match'],
  ] as const)('answers %s', (_name, expression, outcome) => {
    expect(evaluate(expression)).toEqual({ outcome });
  });

  it.each([
    ['an && over a missing flag', 'user.isContractor && user.department == "Sales"', 'no-match'],
    [
      'a missing flag after a true side',
      'user.department == "Sales" || user.isContractor',
      'match',
    ],
    ['an equality, which is null-safe', 'user.countryCode == null || false', 'match'],
    ['an inequality, which is null-safe', '!(user.countryCode != "US")', 'no-match'],
    [
      'the Elvis fallback, which Okta documents',
      '(user.countryCode ?: "") == "" || false',
      'match',
    ],
    ['Arrays.size, which Okta documents for null', 'Arrays.size(user.missingList) == 0', 'match'],
    ['Arrays.isEmpty, which Okta documents for null', 'Arrays.isEmpty(user.missingList)', 'match'],
  ] as const)('keeps %s', (_name, expression, outcome) => {
    expect(evaluate(expression)).toEqual({ outcome });
  });
});

// ADR 0039, tests 6 and 7: a stop is that user's no-match, and OR does not rescue it.
describe('! over a missing value stops', () => {
  it.each([
    ['!user.countryCode', { outcome: 'no-match' }],
    ['!user.countryCode || true', { outcome: 'no-match' }],
    ['true || !user.countryCode', { outcome: 'match' }],
  ] as const)('%s', (expression, expected) => {
    expect(evaluate(expression)).toEqual(expected);
  });

  it('marks a stop the walk may not have reached, so a negation above it withholds', () => {
    expect(
      evaluate('!((user.department > 5 || String.startsWith(user.title, "In")) && false)'),
    ).toEqual(MAY_THROW);
  });

  it('misses where every path stops: text against a number, then ! over nothing', () => {
    // ADR 0039, tests 36 and 7.
    expect(evaluate('!((user.department > 5 || !user.countryCode) && false)')).toEqual({
      outcome: 'no-match',
    });
  });
});

describe('the two public entry points agree', () => {
  it.each([
    'String.toLowerCase(user.countryCode) == "us" || user.department == "Sales"',
    '!String.stringContains(user.title, "Intern")',
    'String.stringContains(user.title, "Intern") && user.department == "Sales"',
    'user.isContractor ? false : true',
    '!((user.department > 5 || !user.countryCode) && false)',
  ])('%s', (expression) => {
    expect(tryEvaluateRuleExpression(expression, user, groups)).toBe(evaluate(expression).outcome);
  });
});
