/**
 * Tests for values that read more than one way: a function over a missing value, CSV text in
 * an `Arrays` slot, `+` with a number, `matches`, `String.replaceFirst` and the deprecated
 * aliases. A verdict stands only when every reading gives it (ADR 0038).
 */
import { describe, expect, it } from 'vitest';
import {
  tryEvaluateRuleExpressionDetailed,
  type RuleMatchResult,
  type RuleUnevaluableReason,
} from './ruleEvaluator';
import type { OktaUser } from './types';

const user = (profile: Record<string, unknown>) =>
  ({ id: '00uFAKE0000000000000', status: 'ACTIVE', profile }) as unknown as OktaUser;

const base = {
  login: 'user@example.com',
  title: 'Senior Engineer',
  department: 'Sales',
  level: 3,
  roles: ['admin', 'dev'],
};

const evaluate = (expression: string, profile: Record<string, unknown> = base) =>
  tryEvaluateRuleExpressionDetailed(expression, user(profile));

const withheld = (reasonCode: RuleUnevaluableReason): RuleMatchResult => ({
  outcome: 'unevaluable',
  reasonCode,
});
const MATCH: RuleMatchResult = { outcome: 'match' };
const NO_MATCH: RuleMatchResult = { outcome: 'no-match' };

describe('the triggering expression', () => {
  const expression = "Arrays.contains('us,uk', String.toLowerCase(user.countryCode))";

  it.each([
    ['US', MATCH],
    ['DE', NO_MATCH],
    [undefined, NO_MATCH],
  ] as const)('answers countryCode %s', (countryCode, expected) => {
    expect(evaluate(expression, { ...base, countryCode })).toEqual(expected);
  });
});

describe('CSV text in an Arrays slot', () => {
  it.each([
    ["Arrays.contains('Sales,Support', user.department)", MATCH],
    ["Arrays.size('a,b,c') == 3", MATCH],
    ["Arrays.isEmpty('a')", NO_MATCH],
    ["Arrays.contains(Arrays.flatten('a,b', 'c'), \"b\")", MATCH],
  ] as const)('answers %s', (expression, expected) => {
    expect(evaluate(expression)).toEqual(expected);
  });

  it.each([
    // Spaces: split as written, " Sales" is no item; trimmed, it is.
    ["Arrays.contains('Support, Sales', user.department)"],
    // Typing: the text "10" or the number 10.
    ["Arrays.contains('10, 20, 30', 10)"],
    ["Arrays.contains('true,x', true)"],
    // Okta prints this one as {10, 20, 30, 40}, which does not say text or number.
    ["Arrays.contains(Arrays.flatten('10, 20, 30, 40'), 40)"],
  ])('withholds %s, where the readings part', (expression) => {
    expect(evaluate(expression)).toEqual(withheld('csv-list'));
  });

  it('withholds a quote or an empty item, which leaves the split open', () => {
    expect(evaluate('Arrays.contains(\'a,"b,c"\', "b")')).toEqual(withheld('csv-list'));
    expect(evaluate('Arrays.contains(\'a,,b\', "b")')).toEqual(withheld('csv-list'));
  });
});

describe('a function over a missing value', () => {
  it.each([
    ['String.len(user.nickName) > 3'],
    ['String.removeSpaces(user.nickName) == "x"'],
    ['Arrays.contains(user.tags, "x")'],
    ['String.toUpperCase(user.nickName) == "X" || user.level == 9'],
  ])('misses %s under null, empty text and a stop', (expression) => {
    expect(evaluate(expression)).toEqual(NO_MATCH);
  });

  it('withholds where the empty-text reading would match', () => {
    expect(evaluate('String.len(user.nickName) == 0')).toEqual(withheld('may-throw'));
    expect(evaluate('String.toLowerCase(user.nickName) == ""')).toEqual(withheld('may-throw'));
  });
});

describe('ordering with a missing value', () => {
  it('misses above it, and withholds below it, where SpEL makes null the lowest', () => {
    expect(evaluate('user.nickName > "a"')).toEqual(NO_MATCH);
    expect(evaluate('3 < user.missingNumber')).toEqual(NO_MATCH);
    expect(evaluate('user.missingNumber < 3')).toEqual(withheld('null-ordering'));
    expect(evaluate('user.missingNumber <= 3')).toEqual(withheld('null-ordering'));
  });
});

describe('text joined with +', () => {
  it('answers text with text, and a fraction rendered once', () => {
    expect(evaluate('user.department + "-" + user.title == "Sales-Senior Engineer"')).toEqual(
      MATCH,
    );
    expect(evaluate('"v" + 1.5 == "v1.5"')).toEqual(MATCH);
  });

  it('withholds a whole number, which may print as 3 or 3.0', () => {
    expect(evaluate('"L" + user.level == "L3"')).toEqual(withheld('concat-non-string'));
    expect(evaluate('"L" + user.level == "L9"')).toEqual(NO_MATCH);
  });
});

describe('matches', () => {
  it.each([
    ['user.title matches "Senior.*"', MATCH],
    ['user.title matches "Junior.*"', NO_MATCH],
    ['user.nickName matches "a.*"', NO_MATCH],
  ] as const)('answers %s', (expression, expected) => {
    expect(evaluate(expression)).toEqual(expected);
  });

  it('withholds where a full match and a find part', () => {
    expect(evaluate('user.title matches "Engineer"')).toEqual(withheld('regex-match-mode'));
  });

  it('withholds a pattern outside the safe subset', () => {
    expect(evaluate('user.title matches "(?=S).*"')).toEqual(withheld('regex-unsupported-syntax'));
  });
});

describe('String.replaceFirst', () => {
  it('answers a plain target', () => {
    expect(evaluate('String.replaceFirst(user.login, "user", "u") == "u@example.com"')).toEqual(
      MATCH,
    );
  });

  it.each([
    ['String.replaceFirst(user.login, ".", "x") == "xser@example.com"'],
    ['String.replaceFirst(user.login, "user", "$0") == "user@example.com"'],
    ['String.replaceFirst(user.login, "", "x") == "xuser@example.com"'],
  ])('withholds %s, where the regex reading differs', (expression) => {
    expect(evaluate(expression)).toEqual(withheld('replace-target'));
  });
});

describe('the deprecated unprefixed aliases', () => {
  it.each([
    ['toUpperCase(user.department) == "SALES"', MATCH],
    ['toLowerCase(user.department) == "sales"', MATCH],
    ['substringBefore(user.login, "@") == "user"', MATCH],
    ['substringAfter(user.login, "@") == "example.com"', MATCH],
    ['substring(user.department, 0, 2) == "Sa"', MATCH],
  ] as const)('reads %s as its String function', (expression, expected) => {
    expect(evaluate(expression)).toEqual(expected);
  });

  it('reads no other bare name', () => {
    expect(evaluate('len(user.department) == 5')).toEqual({
      ...withheld('unknown-fn'),
      functionName: 'len',
    });
  });
});

describe('a missing boolean standing alone', () => {
  it('misses under false and a stop, as does its negation', () => {
    expect(evaluate('user.hasBadge')).toEqual(NO_MATCH);
    expect(evaluate('!user.hasBadge')).toEqual(NO_MATCH);
  });
});

describe('a missing value in a slot that is not the subject', () => {
  // Apache Commons Lang ignores a null separator, replacement or key, which may match.
  it.each([
    ['String.substringBefore(user.login, user.nickName) == "user@example.com"'],
    ['String.substringAfter(user.login, user.nickName) == ""'],
    ['String.replace(user.department, "a", user.nickName) == "Sales"'],
    ['String.replaceFirst(user.department, "a", user.nickName) == "Sales"'],
    ['String.stringSwitch("abc", "d", user.nickName, "X", "b", "Y") == "Y"'],
    // Skipping the null item gives "Sales".
    ['String.join(",", user.department, user.nickName) == "Sales"'],
  ])('withholds %s', (expression) => {
    expect(evaluate(expression)).toEqual(withheld('may-throw'));
  });

  it('misses where no reading gives the value', () => {
    expect(evaluate('String.join(",", user.department, user.nickName) == "x"')).toEqual(NO_MATCH);
    expect(evaluate('String.replace(user.department, "a", user.nickName) == "x"')).toEqual(
      NO_MATCH,
    );
  });
});

describe('CSV text from an attribute', () => {
  it('withholds a match, since Okta may not convert it and stop, and keeps a miss', () => {
    expect(evaluate('Arrays.contains(user.department, "Sales")')).toEqual(withheld('csv-list'));
    expect(evaluate('Arrays.contains(user.department, "x")')).toEqual(NO_MATCH);
    expect(evaluate('Arrays.size(user.department) == 1')).toEqual(withheld('csv-list'));
  });

  it.each([
    ["Arrays.contains('it''s,x', \"x\")"],
    ['Arrays.contains(\'1e3,2\', "2")'],
    ['Arrays.contains(\'10d,2\', "2")'],
    ['Arrays.contains(\'0x1A,2\', "2")'],
    ['Arrays.contains(\'007,2\', "2")'],
    ['Arrays.contains(\'+5,2\', "2")'],
    ['Arrays.contains(\'NaN,2\', "2")'],
    ['Arrays.contains(\'-0,2\', "2")'],
  ])('withholds %s, which a quote or a Java number parse leaves open', (expression) => {
    expect(evaluate(expression)).toEqual(withheld('csv-list'));
  });
});

describe('`$` before a final line terminator', () => {
  it('withholds where a full match and a find part over a trailing newline', () => {
    expect(evaluate('user.note matches "abc$"', { ...base, note: 'abc\n' })).toEqual(
      withheld('regex-match-mode'),
    );
    expect(evaluate('user.note matches "abc$\\s"', { ...base, note: 'abc\n' })).toEqual(MATCH);
  });
});

describe('comparisons chained without parentheses', () => {
  it.each([
    ['user.department matches "S.*" == true'],
    ['user.department == user.department matches "S.*"'],
    ['user.level < 5 == true'],
    ['user.level == 3 != false'],
  ])('withholds %s, which SpEL rejects', (expression) => {
    expect(evaluate(expression)).toEqual(withheld('chained-comparison'));
  });

  it('withholds the whole rule wherever the chain sits', () => {
    expect(evaluate('true || user.level < 5 == true')).toEqual(withheld('chained-comparison'));
  });

  it('answers the parenthesised forms', () => {
    expect(evaluate('(user.department matches "S.*") == true')).toEqual(MATCH);
    expect(evaluate('(user.level < 5) == true')).toEqual(MATCH);
    expect(evaluate('user.department == (user.department matches "S.*")')).toEqual(NO_MATCH);
  });
});

describe('reason codes that state what is the case', () => {
  it('names a null ordering and a missing separator', () => {
    expect(evaluate('user.missingNumber < 3')).toEqual(withheld('null-ordering'));
    expect(evaluate('String.substringAfter(user.login, "#") == ""')).toEqual(
      withheld('separator-not-found'),
    );
  });
});

describe('many readings at once', () => {
  const thirty = Array.from({ length: 30 }, (_, i) => `String.toLowerCase(user.m${i})`).join(', ');

  it.each([
    [`String.join(",", ${thirty}) == "x"`],
    [`Arrays.contains({${thirty}}, "x")`],
    [`Arrays.contains(Arrays.flatten(${thirty}), "x")`],
  ])('gives up past the cap without building every combination: %s', (expression) => {
    const started = globalThis.performance.now();
    const result = evaluate(expression);
    expect(globalThis.performance.now() - started).toBeLessThan(50);
    expect(result.outcome).not.toBe('match');
  });

  it('bounds a group-name call with thirty open arguments', () => {
    const started = globalThis.performance.now();
    const result = tryEvaluateRuleExpressionDetailed(
      `isMemberOfAnyGroupName(${thirty})`,
      user(base),
      [{ id: '00gFAKE0000000000001', name: 'Sales' }],
    );
    expect(globalThis.performance.now() - started).toBeLessThan(50);
    expect(result.outcome).not.toBe('match');
  });
});
