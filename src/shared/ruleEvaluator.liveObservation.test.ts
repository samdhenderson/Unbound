/**
 * The 54 conditions the maintainer ran as real group rules in an Identity Engine org on
 * 2026-12-19, for both users, as ADR 0039 records them. Placeholders only.
 */
import { describe, expect, it } from 'vitest';
import {
  isRefusedAtSave,
  tryEvaluateRuleExpressionDetailed,
  type RuleGroupContext,
  type RuleMatchResult,
} from './ruleEvaluator';
import type { OktaUser } from './types';

const EVERYONE = { id: '00gFAKEEVERYONE', name: 'Everyone' } as const;

/** "Ada Full": every tested attribute set; in Sales Team and admin-east by hand. */
const adaFull = {
  user: {
    id: '00uFAKEADAFULL',
    status: 'ACTIVE',
    profile: {
      login: 'ada.full@example.com',
      email: 'ada.full@example.com',
      firstName: 'Ada',
      lastName: 'Full',
      department: 'Sales',
      title: 'VP Engineering',
      city: 'San Francisco',
      countryCode: 'US',
      employeeNumber: '4521',
      primaryPhone: '555.123.4567',
      level: 5,
      favoriteColors: ['blue', 'red'],
      isContractor: true,
      secondEmail: null,
      mobilePhone: null,
    },
  } as unknown as OktaUser,
  groups: [
    EVERYONE,
    { id: '00gFAKESALESTEAM', name: 'Sales Team' },
    { id: '00gFAKEADMINEAST', name: 'admin-east' },
  ] as RuleGroupContext,
};

/** "Ada Blank": names, login and email only; in no group but Everyone. */
const adaBlank = {
  user: {
    id: '00uFAKEADABLANK',
    status: 'ACTIVE',
    profile: {
      login: 'ada.blank@example.com',
      email: 'ada.blank@example.com',
      firstName: 'Ada',
      lastName: 'Blank',
      secondEmail: null,
      mobilePhone: null,
    },
  } as unknown as OktaUser,
  groups: [EVERYONE] as RuleGroupContext,
};

/**
 * M joined the group, N did not, R Okta refused the rule at save. `not-M` is a result that
 * shows only that the user did not match (tests 19 and 20 had no positive control).
 */
type Seen = 'M' | 'N' | 'R' | 'not-M';

/** test | expression | A | B, as the report lists them. */
const OBSERVED: readonly (readonly [string, string, Seen, Seen])[] = [
  ['1', 'user.firstName == "Ada"', 'M', 'M'],
  ['2', 'String.len(user.costCenter) == 0', 'M', 'M'],
  ['3', 'String.len(user.costCenter) == 0 OR user.firstName == "Ada"', 'M', 'M'],
  ['4', 'String.stringContains(user.costCenter, "x") OR user.firstName == "Ada"', 'M', 'M'],
  ['5', 'user.level < 3', 'N', 'M'],
  ['6', 'user.isContractor OR user.firstName == "Ada"', 'M', 'N'],
  ['7', '!user.countryCode OR user.firstName == "Ada"', 'N', 'N'],
  ['8', 'user.department == "sales"', 'N', 'N'],
  ['9', 'String.stringContains(user.department, "sales")', 'N', 'N'],
  ['10', 'Arrays.contains(user.favoriteColors, "BLUE")', 'N', 'N'],
  ['11', 'isMemberOfGroupName("sales team")', 'M', 'N'],
  ['12', 'true', 'M', 'M'],
  ['13', 'user.department AND true', 'R', 'R'],
  ['14', '!user.department OR user.firstName == "Ada"', 'N', 'N'],
  ['15', 'user.isContractor == "true"', 'N', 'N'],
  ['16', 'user.employeeNumber == 4521', 'N', 'N'],
  ['17', 'user.title matches "VP"', 'R', 'R'],
  ['18', "user.title matches '(?i)vp engineering'", 'R', 'R'],
  ['19', 'isMemberOfGroupNameRegex("admin")', 'not-M', 'not-M'],
  ['20', 'isMemberOfGroupNameRegex("/.*admin.*")', 'not-M', 'not-M'],
  ['21', 'Arrays.contains(\'us, uk\', "uk")', 'M', 'M'],
  ['22', "Arrays.contains('10, 20, 30', 10)", 'N', 'N'],
  ['22b', 'Arrays.contains(user.department, "Sales")', 'M', 'N'],
  ['22c', "Arrays.contains('Sales,Marketing', user.department)", 'M', 'N'],
  ['23', 'user.status == "ACTIVE"', 'R', 'R'],
  ['24', 'user.getInternalProperty("status") == "ACTIVE"', 'M', 'M'],
  ['25', 'user.id != null', 'R', 'R'],
  ['26', 'String.endsWith(user.email, "full@example.com")', 'R', 'R'],
  ['27', 'isMemberOfAnyGroupName("Sales Team", "No Such Group")', 'R', 'R'],
  ['28', 'user.department == "Sales" and user.city == "San Francisco"', 'M', 'N'],
  ['29', 'user.department == "Sales" or user.city == "Nowhere"', 'M', 'N'],
  [
    '30',
    'user.department == "Sales" && user.city == "San Francisco" || user.city == "Nowhere"',
    'M',
    'N',
  ],
  [
    '31',
    'user.department == "Sales" OR user.department == "Marketing" AND user.city == "Nowhere"',
    'M',
    'N',
  ],
  ['32', 'user.firstName == "Ada" OR !user.countryCode', 'M', 'M'],
  ['33', "Arrays.contains('10,20,30', 10)", 'N', 'N'],
  ['34', 'user.favoriteColors[0] == "a" OR user.firstName == "Ada"', 'M', 'N'],
  ['35', 'user.countryCode + "x" == "x"', 'N', 'N'],
  ['36', 'user.employeeNumber > 100', 'N', 'N'],
  ['37', 'user.department > "M"', 'M', 'N'],
  ['38', 'Arrays.get(user.favoriteColors, 9) == "a" OR user.firstName == "Ada"', 'M', 'M'],
  ['39', 'String.substring(user.department, 0, 99) == "Sales"', 'M', 'N'],
  ['40', 'String.substringAfter(user.department, "#") == ""', 'M', 'N'],
  ['41', 'String.substringBefore(user.department, "#") == "Sales"', 'N', 'N'],
  ['42', 'String.replace(user.primaryPhone, ".", "") == "5551234567"', 'M', 'N'],
  ['43', 'user.getInternalProperty("created") != null', 'R', 'R'],
  ['44', 'user.customThing != "x"', 'R', 'R'],
  [
    '45',
    "Arrays.size(user.getGroups({'group.profile.name': 'Sales Team', 'operator': 'EXACT'})) > 0",
    'M',
    'N',
  ],
  ['46', 'not (user.department == "Marketing")', 'M', 'M'],
  ['47', 'user.department eq "Sales"', 'M', 'N'],
  ['48', 'user.department === "Sales"', 'R', 'R'],
  ['49', 'user.department == "Sales";', 'R', 'R'],
  ['50', 'user.isContractor == TRUE', 'M', 'N'],
  ['51', 'user.level + 1 > 5', 'M', 'N'],
  ['52', 'user.profile.department == "Sales"', 'R', 'R'],
];

/** Whether the evaluator's answer is the one the live org gave. */
function agrees(seen: Seen, result: RuleMatchResult): boolean {
  switch (seen) {
    case 'M':
      return result.outcome === 'match';
    case 'N':
      return result.outcome === 'no-match';
    case 'not-M':
      return result.outcome !== 'match';
    case 'R':
      return result.outcome === 'unevaluable' && isRefusedAtSave(result.reasonCode);
  }
}

/**
 * Refusals that came from the org's schema, which a user object does not show, with the
 * answer the evaluator gives from the user alone. Ada Blank has no department, so test 13
 * cannot see it is text, and its missing value stops the AND. Test 44 names an attribute
 * not in the schema; a rule that exists was accepted, so the attribute reads as missing.
 * The builder's schema lints catch both before save.
 */
const SCHEMA_REFUSALS: Readonly<Record<string, Seen>> = { '13 B': 'N', '44 A': 'M', '44 B': 'M' };

const cases = OBSERVED.flatMap(([test, expression, a, b]) => [
  [`${test} A`, expression, SCHEMA_REFUSALS[`${test} A`] ?? a, adaFull] as const,
  [`${test} B`, expression, SCHEMA_REFUSALS[`${test} B`] ?? b, adaBlank] as const,
]);

describe('the live observation of 2026-12-19, both users', () => {
  it('covers all 54 conditions', () => {
    expect(OBSERVED).toHaveLength(54);
  });

  it('sets aside only cells Okta refused', () => {
    const refused = OBSERVED.flatMap(([test, , a, b]) => [
      ...(a === 'R' ? [`${test} A`] : []),
      ...(b === 'R' ? [`${test} B`] : []),
    ]);
    expect(refused).toEqual(expect.arrayContaining(Object.keys(SCHEMA_REFUSALS)));
  });

  it.each(cases)('test %s: %s gives %s', (_test, expression, seen, fixture) => {
    const result = tryEvaluateRuleExpressionDetailed(expression, fixture.user, fixture.groups);
    expect({ seen, agrees: agrees(seen, result), result }).toMatchObject({ seen, agrees: true });
  });
});

/** The answer for one fixture, outcome first. */
function answer(expression: string, fixture: typeof adaFull, groups = fixture.groups) {
  return tryEvaluateRuleExpressionDetailed(expression, fixture.user, groups);
}

/**
 * Shapes beside the 54 that the results do not settle: an N is "false, or the rule
 * stopped", so a verdict stands only where every reading still consistent with the report
 * gives it. Each withholds with a typed reason.
 */
describe('what the 54 results leave open', () => {
  // Test 35 B rules out only "" (and "x"): null flowing on, "nullx" and a stop remain.
  it.each([
    'user.countryCode + "x" == null',
    'String.len(user.countryCode + "x") < 3',
    '(user.countryCode + "x") < "a"',
    'user.countryCode + "x" != "nullx"',
  ])('withholds missing + text: %s', (expression) => {
    expect(answer(expression, adaBlank)).toMatchObject({ outcome: 'unevaluable' });
  });

  it('keeps 35 B, which every reading misses', () => {
    expect(answer('user.countryCode + "x" == "x"', adaBlank)).toEqual({ outcome: 'no-match' });
  });

  // Test 51 B fits null, the missing number read as 0, or a stop.
  it.each(['user.level + 1 > 0', 'user.level + 1 == 1'])(
    'withholds missing + number: %s',
    (expression) => {
      expect(answer(expression, adaBlank)).toMatchObject({ outcome: 'unevaluable' });
    },
  );

  // Test 11 matched across ASCII letter case only.
  it.each([
    ['İstanbul', 'istanbul'],
    ['Café', 'cafe'],
    ['Sales Team ', 'Sales Team'],
  ])('withholds group %j against %j, which ASCII case alone does not settle', (name, arg) => {
    const groups = [EVERYONE, { id: '00gFAKECASE', name }];
    expect(answer(`isMemberOfGroupName("${arg}")`, adaFull, groups)).toEqual({
      outcome: 'unevaluable',
      reasonCode: 'group-name-case',
    });
    expect(answer(`!isMemberOfGroupName("${arg}")`, adaFull, groups).outcome).not.toBe('match');
  });

  it('matches a name differing only in ASCII case, and misses an unrelated one', () => {
    expect(answer('isMemberOfGroupName("ADMIN-EAST")', adaFull)).toEqual({ outcome: 'match' });
    expect(answer('isMemberOfGroupName("Café")', adaFull)).toEqual({ outcome: 'no-match' });
  });

  // Tests 15 and 16 are N: false, or the rule stopped.
  it.each([
    'user.isContractor != "true"',
    'user.employeeNumber != 4521',
    'not (user.employeeNumber == 4521)',
    'user.level != "5"',
  ])('withholds the negation of an unlike-type equality: %s', (expression) => {
    expect(answer(expression, adaFull)).toMatchObject({ outcome: 'unevaluable' });
  });

  // Test 5 fits null-lowest and a missing number read as 0; test 37 also fits a stop.
  it.each([
    'user.level < -1',
    'user.level > -1',
    'user.level >= 0',
    'user.level < user.costCenter',
    'user.isContractor < true',
  ])('withholds an ordering the readings part on: %s', (expression) => {
    expect(answer(expression, adaBlank)).toMatchObject({ outcome: 'unevaluable' });
  });

  // Test 38 A shows only "no stop, and not a".
  it.each([
    'Arrays.get(user.favoriteColors, 9) == null',
    'Arrays.get(user.favoriteColors, 9) > "a"',
    'Arrays.get(user.favoriteColors, 9) < "b"',
  ])('withholds Arrays.get past the end: %s', (expression) => {
    expect(answer(expression, adaFull)).toMatchObject({ outcome: 'unevaluable' });
  });

  it('keeps Arrays.get past the end unequal to a text', () => {
    expect(answer('Arrays.get(user.favoriteColors, 9) != "a"', adaFull)).toEqual({
      outcome: 'match',
    });
  });

  // Test 22b ran Arrays.contains only.
  it.each(['Arrays.get(user.department, 0) == "Sales"', 'Arrays.size(user.department) == 1'])(
    'withholds a text attribute as a list outside Arrays.contains: %s',
    (expression) => {
      expect(answer(expression, adaFull)).toEqual({
        outcome: 'unevaluable',
        reasonCode: 'csv-list',
      });
    },
  );

  // Only Arrays.contains was run live; Okta's reference prints flatten's items as numbers.
  it.each([
    "Arrays.contains(Arrays.flatten('10, 20, 30, 40'), 40)",
    "Arrays.contains(Arrays.add('10, 20', 30), 10)",
    "Arrays.toCsvString('1.0, 2') == '1.0,2'",
  ])('withholds typing CSV items outside Arrays.contains: %s', (expression) => {
    expect(answer(expression, adaFull)).toEqual({
      outcome: 'unevaluable',
      reasonCode: 'csv-list',
    });
  });
});

/** What the corrected cells 38 B and 41 A leave open (ADR 0039, §3). */
describe('Arrays.get on a missing list, and substringBefore without its separator', () => {
  it('reads Arrays.get on a missing list as no stop, and not "a"', () => {
    expect(answer('Arrays.get(user.favoriteColors, 9) != "a"', adaBlank)).toEqual({
      outcome: 'match',
    });
    expect(answer('Arrays.get(user.favoriteColors, 0) == "a" OR true', adaBlank)).toEqual({
      outcome: 'match',
    });
  });

  it.each([
    'Arrays.get(user.favoriteColors, 9) == null',
    'Arrays.get(user.favoriteColors, 0) > "a"',
    'Arrays.get(user.favoriteColors, 0) < "b"',
  ])('withholds what Arrays.get on a missing list is: %s', (expression) => {
    expect(answer(expression, adaBlank)).toEqual({
      outcome: 'unevaluable',
      reasonCode: 'index-out-of-range',
    });
  });

  it('keeps the index form stopping on a missing list (test 34 B)', () => {
    expect(answer('user.favoriteColors[0] == "a" OR true', adaBlank)).toEqual({
      outcome: 'no-match',
    });
  });

  it.each([
    'String.substringBefore(user.department, "#") == ""',
    'String.substringBefore(user.department, "#") == null',
    'String.len(String.substringBefore(user.department, "#")) == 0',
    'String.substringBefore(user.department, "#") != "x"',
    'not (String.substringBefore(user.department, "#") == "Sales")',
  ])('withholds substringBefore without its separator: %s', (expression) => {
    expect(answer(expression, adaFull)).toMatchObject({ outcome: 'unevaluable' });
  });

  it('keeps the separator-found case and substringAfter (test 40 A) answering', () => {
    expect(answer('String.substringBefore(user.department, "l") == "Sa"', adaFull)).toEqual({
      outcome: 'match',
    });
    expect(answer('String.substringAfter(user.department, "#") == ""', adaFull)).toEqual({
      outcome: 'match',
    });
  });
});
