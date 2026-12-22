/**
 * Tests for every part of a condition Okta may stop on, not only a missing value: ordering
 * across types, an index past the list, a non-boolean truth value, and `!` over `null`. Each
 * reads as "false, or the rule stops", so no `|| true`, ternary or negation rescues it, and a
 * read Okta may reject at save withholds the whole rule wherever it sits (ADR 0037).
 */
import { describe, expect, it } from 'vitest';
import {
  evaluateRuleNode,
  parseRuleExpression,
  tryEvaluateRuleExpression,
  tryEvaluateRuleExpressionDetailed,
  type RuleMatchResult,
} from './ruleEvaluator';
import type { OktaUser } from './types';

const user = {
  id: '00uFAKE0000000000000',
  status: 'ACTIVE',
  profile: {
    login: 'user@example.com',
    department: 'Sales',
    n: 4,
    flag: true,
    roles: ['admin', 'dev'],
  },
} as unknown as OktaUser;

const MAY_THROW: RuleMatchResult = { outcome: 'unevaluable', reasonCode: 'may-throw' };

const evaluate = (expression: string, subject: OktaUser = user) =>
  tryEvaluateRuleExpressionDetailed(expression, subject);

describe('an operand Okta may stop on is never rescued (item 1)', () => {
  it.each([
    ['ordering a string against a number', 'user.department > 5 || true'],
    ['ordering two booleans', 'user.flag > false || true'],
    ['an index past the list', 'user.roles[9] == "a" || true'],
    ['a string under && in a ternary test', '(user.department && true) ? true : true'],
    ['a number under && in a ternary test', '(user.n && true) ? true : true'],
    ['a number as a ternary test', 'user.n ? true : true'],
    ['a type mismatch inside a function', 'String.startsWith(user.n, "4") || true'],
  ])('withholds %s', (_name, expression) => {
    expect(evaluate(expression)).toEqual(MAY_THROW);
  });

  // A live org neither stopped nor gave "a" for these (ADR 0039, tests 38 and 39).
  it.each([
    ['Arrays.get past the list', 'Arrays.get(user.roles, 9) == "a" || true'],
    ['a substring past the end', 'String.substring(user.department, 0, 99) == "x" || true'],
  ])('answers %s, which does not stop', (_name, expression) => {
    expect(evaluate(expression)).toEqual({ outcome: 'match' });
  });

  // Okta refuses a condition whose AND or OR operand is text at save (ADR 0039, test 13);
  // a number or a list is read the same way.
  it.each([
    ['a string under && standing alone', 'user.department && true', 'condition-not-boolean'],
    ['a string as a truth value', 'user.department && true || true', 'condition-not-boolean'],
    ['a string literal under ||', '"x" || false || true', 'condition-not-boolean'],
    ['a list under ||', 'user.roles || true', 'condition-not-boolean'],
    ['a number under ||', 'user.n || false', 'condition-not-boolean'],
    ['a negated truth value', '!(user.n && true)', 'not-a-boolean'],
  ] as const)('withholds %s with its own reason', (_name, expression, reasonCode) => {
    expect(evaluate(expression)).toEqual({ outcome: 'unevaluable', reasonCode });
  });

  it('misses an index past the list standing alone: a null and a stop both miss', () => {
    expect(evaluate('user.roles[9] == "a" && true')).toEqual({ outcome: 'no-match' });
  });

  it('keeps a false under && whichever way Okta reads the other side', () => {
    expect(evaluate('user.department > 5 && false')).toEqual({ outcome: 'no-match' });
  });

  it('keeps a gap in our own data rescuable: a not-found substringAfter is a value', () => {
    expect(evaluate('String.substringAfter(user.department, "#") == "x" || true')).toEqual({
      outcome: 'match',
    });
  });
});

// A live org saw ! over a missing value stop, and OR not rescue it (ADR 0039, tests 6 and 7).
describe('! over a missing value stops (item 2)', () => {
  it.each([
    ['standing alone', '!user.countryCode', { outcome: 'no-match' }],
    ['under &&', '!user.countryCode && true', { outcome: 'no-match' }],
    ['under || with a true side', '!user.countryCode || true', { outcome: 'no-match' }],
    ['negated again', '!(!user.countryCode)', { outcome: 'no-match' }],
    ['as a ternary test', '!user.countryCode ? false : true', { outcome: 'no-match' }],
    ['after a true side, never reached', 'true || !user.countryCode', { outcome: 'match' }],
  ] as const)('%s', (_name, expression, expected) => {
    expect(evaluate(expression)).toEqual(expected);
  });
});

describe('a read Okta may reject at save withholds the whole rule (item 3)', () => {
  it.each([
    ['user.status after a true side', 'true || user.status == "ACTIVE"', 'top-level-field'],
    ['user.status under a false &&', 'user.status == "ACTIVE" && false', 'top-level-field'],
    ['user.id', 'user.department == "Sales" || user.id == "x"', 'top-level-field'],
    ['user.type', 'user.type == "x" || true', 'field-not-fetched'],
    ['user.credentials', 'true || user.credentials == null', 'field-not-fetched'],
    [
      'an undocumented internal property',
      'user.department == "Sales" || user.getInternalProperty("foo") == "x"',
      // Refused at save, as "created" was (ADR 0039, test 43).
      'internal-property-name',
    ],
  ] as const)('%s', (_name, expression, reasonCode) => {
    expect(evaluate(expression)).toEqual({ outcome: 'unevaluable', reasonCode });
    expect(tryEvaluateRuleExpression(expression, user)).toBe('unevaluable');
  });
});

describe('the functions Okta documents for null answer (item 5)', () => {
  it.each([
    ['Arrays.size of an unset attribute', 'Arrays.size(user.missingList) == 0'],
    ['Arrays.size of null', 'Arrays.size(null) == 0'],
    ['Arrays.size of NULL', 'Arrays.size(NULL) == 0'],
    ['Arrays.isEmpty of an unset attribute', 'Arrays.isEmpty(user.missingList)'],
    ['Arrays.isEmpty of null', 'Arrays.isEmpty(null)'],
    ['negated, unflagged', '!(Arrays.size(user.missingList) > 0)'],
  ])('%s', (_name, expression) => {
    expect(evaluate(expression)).toEqual({ outcome: 'match' });
  });
});

describe('user.getInternalProperty("id") (item 6)', () => {
  it('reads the account id', () => {
    expect(evaluate('user.getInternalProperty("id") == "00uFAKE0000000000000"')).toEqual({
      outcome: 'match',
    });
    expect(evaluate('user.getInternalProperty("id") == "00uFAKE0000000000001"')).toEqual({
      outcome: 'no-match',
    });
  });

  it('withholds when the response carried no id', () => {
    const noId = { ...user, id: undefined } as unknown as OktaUser;
    expect(evaluate('user.getInternalProperty("id") == "x"', noId)).toEqual({
      outcome: 'unevaluable',
      reasonCode: 'field-not-fetched',
    });
  });
});

// stringContains over a missing value was seen not to stop (ADR 0039, test 4); startsWith
// was not, so it carries the mark.
describe('a clause that is false or stops (item 4)', () => {
  it('reports false with the stop marked, never a withheld value', () => {
    const parsed = parseRuleExpression('String.startsWith(user.title, "a")');
    if (!parsed.ok) throw new Error('fixture does not parse');
    expect(evaluateRuleNode(parsed.ast, { user })).toEqual({
      resolved: true,
      value: false,
      orStops: true,
    });
  });

  it('still withholds a clause that is true or stops', () => {
    const parsed = parseRuleExpression('!String.startsWith(user.title, "a")');
    if (!parsed.ok) throw new Error('fixture does not parse');
    expect(evaluateRuleNode(parsed.ast, { user })).toEqual({
      resolved: false,
      reasonCode: 'may-throw',
    });
  });
});
