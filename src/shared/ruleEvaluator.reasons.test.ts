/**
 * Tests for syntax SpEL does not have (`===`, `!==`, a `;`), which withholds the whole rule,
 * for the reason codes split out of `operand-type`, for `unknown-fn` naming its function, and
 * for {@link ruleNodeMayStop}. See docs/rule-expression.md, "Readings".
 */
import { describe, expect, it } from 'vitest';
import {
  checkRuleNodeSupport,
  parseRuleExpression,
  ruleNodeMayStop,
  tryEvaluateRuleExpressionDetailed,
  type RuleMatchResult,
  type RuleUnevaluableReason,
} from './ruleEvaluator';
import { parseRuleSource } from './rules/ruleParser';
import { unevaluableReasonText } from './rules/unevaluableReasonText';
import type { OktaUser } from './types';

const user = (profile: Record<string, unknown>) =>
  ({ id: '00uFAKE0000000000000', status: 'ACTIVE', profile }) as unknown as OktaUser;

const base = { department: 'Sales', level: 3, roles: ['admin', 'dev'] };

const evaluate = (expression: string, profile: Record<string, unknown> = base) =>
  tryEvaluateRuleExpressionDetailed(expression, user(profile));

const withheld = (reasonCode: RuleUnevaluableReason): RuleMatchResult => ({
  outcome: 'unevaluable',
  reasonCode,
});

describe('syntax SpEL does not have', () => {
  it.each([
    'user.department === "Sales"',
    'user.department !== "Sales"',
    'true || user.department === "Sales"',
    'user.department == "Sales" && user.level !== 4',
  ])('withholds %s wherever the strict operator sits', (expression) => {
    expect(evaluate(expression)).toEqual(withheld('strict-equality'));
  });

  it.each([
    'user.department == "Sales";',
    ';user.department == "Sales"',
    '(user.department == "Sales";)',
    'false && user.department == "Sales";',
  ])('withholds %s, which holds a ;', (expression) => {
    expect(evaluate(expression)).toEqual(withheld('semicolon'));
  });

  it('reads a ; inside a string as text', () => {
    expect(evaluate('user.department == "a;b"')).toEqual({ outcome: 'no-match' });
  });

  it('flags the root of the builder’s parse too, so the preview agrees', () => {
    const parsed = parseRuleSource('user.department == "Sales";');
    expect(parsed.ok && checkRuleNodeSupport(parsed.ast)).toEqual({
      supported: false,
      reasonCode: 'semicolon',
    });
  });

  it('still answers the SpEL word spellings', () => {
    expect(evaluate('user.department eq "Sales"')).toEqual({ outcome: 'match' });
    expect(evaluate('user.department == "Sales" and user.level gt 2')).toEqual({
      outcome: 'match',
    });
  });
});

describe('reason codes that say what is the case', () => {
  it.each([
    ['user.roles == null', 'list-equality'],
    ['user.roles != "admin,dev"', 'list-equality'],
    ['{"a"} == {"a"}', 'list-equality'],
    ['user.manager == "x"', 'attribute-shape'],
    ['Arrays.contains(user.nested, "x")', 'attribute-shape'],
    ['String.replace(user.department, "", "x") == "x"', 'empty-target'],
    // Text against a number now misses (ADR 0039, test 36); a list against one declines.
    ['user.roles > 5', 'operand-type'],
  ] as const)('%s withholds as %s', (expression, reasonCode) => {
    const profile = { ...base, manager: { id: 'x' }, nested: [['a']] };
    expect(evaluate(expression, profile)).toEqual(withheld(reasonCode));
  });

  it('withholds a missing list in Arrays.add as a part Okta may stop on', () => {
    expect(evaluate('Arrays.size(Arrays.add(user.nums, 40)) > 0', {})).toEqual(
      withheld('may-throw'),
    );
  });

  it('names the function it could not evaluate, as data', () => {
    expect(evaluate('Time.now() > user.level')).toEqual({
      ...withheld('unknown-fn'),
      functionName: 'Time.now',
    });
    expect(
      evaluate('user.department == "Sales" && String.reverse(user.department) == "x"'),
    ).toEqual({ ...withheld('unknown-fn'), functionName: 'String.reverse' });
  });

  it('leaves the name out when the callee has none', () => {
    expect(evaluate('user.department.trim() == "x"')).toEqual(withheld('unknown-fn'));
  });

  it('carries the name on a clause-level support check', () => {
    const parsed = parseRuleExpression('Convert.toInt(user.level) > 1');
    expect(parsed.ok && checkRuleNodeSupport(parsed.ast)).toEqual({
      supported: false,
      reasonCode: 'unknown-fn',
      functionName: 'Convert.toInt',
    });
  });
});

describe('ruleNodeMayStop: false, or Okta stops, when an attribute is unset', () => {
  const mayStop = (text: string) => {
    const parsed = parseRuleSource(text);
    if (!parsed.ok) throw new Error(text);
    return ruleNodeMayStop(parsed.ast);
  };

  it.each([
    'user.isContractor',
    '!user.isContractor',
    // Test 37 B (missing > text) also fits a stop (ADR 0039, §3).
    'user.level > 3',
    'String.startsWith(user.title, "VP")',
    'Arrays.contains(user.roles, "admin")',
  ])('%s may stop', (text) => {
    expect(mayStop(text)).toBe(true);
  });

  it.each([
    'user.department == "Sales"',
    'user.department != null',
    'Arrays.size(user.roles) > 0',
    'Arrays.isEmpty(user.roles)',
    'isMemberOfGroup("00gFAKE0000000000001")',
    'user.getInternalProperty("status") == "ACTIVE"',
    'true',
    // Refused at save, so it never runs (ADR 0039, tests 17 and 18).
    'user.title matches "VP.*"',
  ])('%s never stops on an unset attribute', (text) => {
    expect(mayStop(text)).toBe(false);
  });
});

describe('unevaluableReasonText names the function only when it prints cleanly', () => {
  it('names a short plain callee', () => {
    expect(unevaluableReasonText('unknown-fn', 'Time.now')).toBe(
      'Calls Time.now, which this panel does not evaluate.',
    );
  });

  it('falls back to the generic sentence for a long name or other characters', () => {
    const generic = 'Calls a function this panel does not evaluate.';
    expect(unevaluableReasonText('unknown-fn', `A.${'b'.repeat(60)}`)).toBe(generic);
    expect(unevaluableReasonText('unknown-fn', 'Time\u200b.now')).toBe(generic);
    expect(unevaluableReasonText('unknown-fn', 'Time.\u202enow')).toBe(generic);
  });
});

describe('a comma jsep drops withholds the whole rule', () => {
  it.each([
    'user.department == "Sales",',
    ',user.department == "Sales"',
    'true || user.department == "Sales" ,',
  ])('%s', (expression) => {
    expect(
      tryEvaluateRuleExpressionDetailed(expression, {
        id: '00uFAKECOMMA',
        status: 'ACTIVE',
        profile: { department: 'Sales' },
      } as unknown as OktaUser),
    ).toEqual({ outcome: 'unevaluable', reasonCode: 'stray-comma' });
  });

  it('keeps a comma inside a call, and leaves two expressions to the grammar gate', () => {
    const user = { id: '00uFAKECOMMA', status: 'ACTIVE', profile: {} } as unknown as OktaUser;
    expect(tryEvaluateRuleExpressionDetailed('String.startsWith("ab", "a")', user)).toEqual({
      outcome: 'match',
    });
    expect(tryEvaluateRuleExpressionDetailed('user.a == "x", user.b == "y"', user)).toMatchObject({
      reasonCode: 'unsupported-node',
    });
  });
});
