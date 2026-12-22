/**
 * Tests for how a group-rule condition reads the account's own fields: `user.status` and
 * the other top-level fields are withheld (Okta documents that a group rule cannot read
 * `user.status` directly), and `user.getInternalProperty("status")` is read from the
 * account's status, as Okta's reference documents.
 */
import { describe, expect, it } from 'vitest';
import {
  USER_TOP_LEVEL_FIELDS,
  checkRuleNodeSupport,
  evaluateRuleNode,
  parseRuleExpression,
  tryEvaluateRuleExpression,
  tryEvaluateRuleExpressionDetailed,
} from './ruleEvaluator';
import type { OktaUser, UserStatus } from './types';

const user = {
  id: '00uFAKE0000000000000',
  status: 'ACTIVE',
  created: '2020-01-01T00:00:00.000Z',
  lastLogin: '2026-01-01T00:00:00.000Z',
  profile: {
    login: 'user@example.com',
    department: 'Sales',
  },
} as unknown as OktaUser;

const withStatus = (status: UserStatus | undefined): OktaUser =>
  ({ ...user, status }) as unknown as OktaUser;

const evaluate = (expression: string, subject: OktaUser = user) =>
  tryEvaluateRuleExpressionDetailed(expression, subject);

describe('a top-level account field read as user.<name>', () => {
  it.each([...USER_TOP_LEVEL_FIELDS])('withholds user.%s with top-level-field', (field) => {
    expect(evaluate(`user.${field} == "x"`)).toEqual({
      outcome: 'unevaluable',
      reasonCode: 'top-level-field',
    });
  });

  it('no longer reads user.status off the account', () => {
    expect(evaluate('user.status == "ACTIVE"')).toEqual({
      outcome: 'unevaluable',
      reasonCode: 'top-level-field',
    });
    expect(evaluate('user.status == "SUSPENDED"')).toEqual({
      outcome: 'unevaluable',
      reasonCode: 'top-level-field',
    });
    expect(evaluate('user["status"] == "ACTIVE"')).toEqual({
      outcome: 'unevaluable',
      reasonCode: 'top-level-field',
    });
  });

  it('withholds even when the profile carries an attribute of that name', () => {
    const shadowed = {
      ...user,
      profile: { ...user.profile, status: 'ACTIVE' },
    } as unknown as OktaUser;
    expect(evaluate('user.status == "ACTIVE"', shadowed)).toEqual({
      outcome: 'unevaluable',
      reasonCode: 'top-level-field',
    });
  });

  it('withholds the whole rule wherever the read sits, since Okta may refuse it', () => {
    for (const expression of [
      'user.status == "ACTIVE" || user.department == "Sales"',
      'user.department == "Sales" || user.status == "ACTIVE"',
      'user.status == "ACTIVE" && user.department == "Engineering"',
    ]) {
      expect(evaluate(expression)).toEqual({
        outcome: 'unevaluable',
        reasonCode: 'top-level-field',
      });
    }
  });

  it('is refused at the grammar gate, and an ungated walk withholds it too', () => {
    const parsed = parseRuleExpression('user.status == "ACTIVE"');
    if (!parsed.ok) throw new Error('fixture does not parse');
    expect(checkRuleNodeSupport(parsed.ast)).toEqual({
      supported: false,
      reasonCode: 'top-level-field',
    });
    expect(evaluateRuleNode(parsed.ast, { user })).toEqual({
      resolved: false,
      reasonCode: 'top-level-field',
    });
  });
});

describe('user.getInternalProperty("status")', () => {
  it('reads the account status', () => {
    expect(evaluate('user.getInternalProperty("status") == "ACTIVE"')).toEqual({
      outcome: 'match',
    });
    expect(evaluate("user.getInternalProperty('status') == 'SUSPENDED'")).toEqual({
      outcome: 'no-match',
    });
    expect(evaluate('"ACTIVE" != user.getInternalProperty("status")')).toEqual({
      outcome: 'no-match',
    });
  });

  it.each([
    'STAGED',
    'PROVISIONED',
    'RECOVERY',
    'PASSWORD_EXPIRED',
    'LOCKED_OUT',
    'SUSPENDED',
  ] as const)('answers for a user whose status is %s', (status) => {
    expect(
      tryEvaluateRuleExpression(
        `user.getInternalProperty("status") == "${status}"`,
        withStatus(status),
      ),
    ).toBe('match');
  });

  it('withholds for a deactivated user: Okta says DEPROVISIONED is not supported for the call', () => {
    expect(
      evaluate(
        'user.getInternalProperty("status") == "DEPROVISIONED"',
        withStatus('DEPROVISIONED'),
      ),
    ).toEqual({ outcome: 'unevaluable', reasonCode: 'internal-property' });
  });

  it('withholds when the response carried no status', () => {
    expect(
      evaluate('user.getInternalProperty("status") == "ACTIVE"', withStatus(undefined)),
    ).toEqual({ outcome: 'unevaluable', reasonCode: 'field-not-fetched' });
  });

  // Okta refuses an undocumented name at save (ADR 0039, test 43).
  it('withholds an undocumented property with internal-property-name, not unknown-fn', () => {
    expect(evaluate('user.getInternalProperty("created") == "x"')).toEqual({
      outcome: 'unevaluable',
      reasonCode: 'internal-property-name',
    });
  });

  it('keeps a documented property from blocking a disjunction it does not settle', () => {
    expect(evaluate('user.getInternalProperty("id") == "x" || user.department == "Sales"')).toEqual(
      { outcome: 'match' },
    );
  });

  it('withholds the whole rule for an undocumented property, wherever it sits', () => {
    expect(
      evaluate('user.getInternalProperty("created") == "x" || user.department == "Sales"'),
    ).toEqual({ outcome: 'unevaluable', reasonCode: 'internal-property-name' });
  });

  it.each([
    ['no argument', 'user.getInternalProperty() == "ACTIVE"', 'fn-arity'],
    ['two arguments', 'user.getInternalProperty("status", "x") == "ACTIVE"', 'fn-arity'],
    [
      'a non-literal argument',
      'user.getInternalProperty(user.department) == "ACTIVE"',
      'internal-property',
    ],
  ] as const)('refuses %s at the grammar gate', (_name, expression, reasonCode) => {
    expect(evaluate(expression)).toEqual({ outcome: 'unevaluable', reasonCode });
  });
});
