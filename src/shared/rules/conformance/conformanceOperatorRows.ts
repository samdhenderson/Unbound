/**
 * @module shared/rules/conformance/conformanceOperatorRows
 * @description Conformance rows for comparisons, connectives, literals, syntax and the sources a
 * condition reads. See docs/rule-expression.md, "Conformance corpus".
 */
import {
  CASE,
  MISSING_ORDERED,
  MISSING_TRUTH,
  NEGATED_NULL_OBSERVED,
  OKTA,
  SPEL_ONLY,
  TYPES,
  UNLISTED,
} from './conformanceCitations';
import {
  MATCH as M,
  NO_MATCH as N,
  agreed as A,
  documented as D,
  observed,
  refused as R,
  row,
  suspect as S,
  withheld as W,
  type ConformanceRow,
} from './conformanceTypes';

const NEGATED_NULL = observed(NEGATED_NULL_OBSERVED);
/** Null-safe equality: Okta's null and blank checks compare a missing value without stopping. */
const NULL_EQ = D(OKTA.nullBlankSample);
const SPEL_SYNTAX = S('spel-syntax', 'low', ...SPEL_ONLY);
/** A missing value ordered below a value, or a stop, or syntax Okta refuses: none match. */
const MISSING_ORDERED_OR_REFUSED = A(...MISSING_ORDERED, 'refused-at-save');
/** A missing value as the whole condition, which Okta may also refuse as not a Boolean. */
const MISSING_TRUTH_OR_REFUSED = A(...MISSING_TRUTH, 'refused-at-save');
/** JavaScript syntax jsep reads and SpEL has no token for: Okta may refuse it or read it otherwise. */
const NOT_SPEL = W('spel-syntax');

const comparisons: ConformanceRow[][] = [
  row('user.department == "Sales"', 6, {
    populated: [M, D(OKTA.helpCity)],
    contrasting: [N, D(OKTA.helpCity)],
    sparse: [N, NULL_EQ],
    deprovisioned: [M, D(OKTA.helpCity)],
  }),
  row('user.department == "sales"', 7, {
    populated: [N, S('case-sensitivity', 'medium', ...CASE)],
    contrasting: [N, A(...CASE)],
    sparse: [N, NULL_EQ],
  }),
  row('user.department != "Sales"', 8, {
    populated: [N, D(OKTA.equalityNote)],
    contrasting: [M, D(OKTA.equalityNote)],
    sparse: [M, NULL_EQ],
  }),
  row("user.department == 'Sales'", 9, {
    populated: [M, D(OKTA.stringConstant)],
    contrasting: [N, D(OKTA.stringConstant)],
    sparse: [N, NULL_EQ],
  }),
  row('user.costCenter == null', 10, {
    populated: [N, D(OKTA.blankCheck)],
    contrasting: [N, D(OKTA.nullCheck)],
    sparse: [M, D(OKTA.nullCheck)],
  }),
  row('user.department != null', 11, {
    populated: [M, D(OKTA.nullBlankSample)],
    contrasting: [M, D(OKTA.nullBlankSample)],
    sparse: [N, D(OKTA.nullBlankSample)],
  }),
  row('user.costCenter == ""', 12, {
    populated: [M, D(OKTA.blankCheck)],
    contrasting: [N, D(OKTA.blankCheck)],
    sparse: [N, D(OKTA.blankCheck)],
  }),
  row('user.costCenter != null AND user.costCenter != ""', 13, {
    populated: [N, D(OKTA.nullBlankSample)],
    contrasting: [M, D(OKTA.nullBlankSample)],
    sparse: [N, D(OKTA.nullBlankSample)],
  }),
  row('"Sales" == user.department', 14, {
    populated: [M, D(OKTA.helpEquality)],
    contrasting: [N, D(OKTA.helpEquality)],
    sparse: [N, NULL_EQ],
  }),
  row('user.salary >= 1000000', 15, {
    populated: [M, D(OKTA.salaryGte)],
    contrasting: [N, D(OKTA.salaryGte)],
    sparse: [N, A(...MISSING_ORDERED)],
  }),
  row('user.salary > 1000000', 16, {
    populated: [M, D(OKTA.helpSalary)],
    contrasting: [N, D(OKTA.helpSalary)],
    sparse: [N, A(...MISSING_ORDERED)],
  }),
  // SpEL orders null below every value, so `null < 3` is true there and a stop is not.
  row('user.level < 3', 17, {
    populated: [N, D(OKTA.relational)],
    contrasting: [M, D(OKTA.relational)],
    sparse: [R('null-ordering'), W('null-ordering')],
  }),
  row('user.level == 5', 18, {
    populated: [M, D(OKTA.ternary)],
    contrasting: [N, D(OKTA.ternary)],
    sparse: [N, NULL_EQ],
  }),
  row('user.level == 5.0', 19, {
    populated: [M, S('mixed-type-comparison', 'low', 'spel-equality', 'strict-types')],
    contrasting: [N, A('spel-equality', 'strict-types')],
    sparse: [N, NULL_EQ],
  }),
  row('user.employeeNumber == 4521', 20, {
    populated: [N, S('mixed-type-comparison', 'medium', ...TYPES)],
    contrasting: [N, A(...TYPES)],
    sparse: [N, NULL_EQ],
  }),
  row('user.level == "5"', 21, {
    populated: [N, S('mixed-type-comparison', 'medium', ...TYPES)],
    contrasting: [N, A(...TYPES)],
    sparse: [N, NULL_EQ],
  }),
  row('user.employeeNumber > 100', 22, {
    populated: [R('operand-type'), W('mixed-type-comparison')],
    contrasting: [R('operand-type'), W('mixed-type-comparison')],
    sparse: [N, A(...MISSING_ORDERED)],
  }),
  row('user.department > "M"', 23, {
    populated: [M, S('string-ordering', 'medium', 'lexicographic', 'stop')],
    contrasting: [N, A('lexicographic', 'stop')],
    sparse: [N, A(...MISSING_ORDERED)],
  }),
  row('user.costCenter > ""', 24, {
    populated: [N, A('lexicographic', 'stop')],
    contrasting: [M, S('string-ordering', 'medium', 'lexicographic', 'stop')],
    sparse: [N, A(...MISSING_ORDERED)],
  }),
  row('user.costCenter > " "', undefined, {
    populated: [N, A('lexicographic', 'stop')],
    contrasting: [M, S('string-ordering', 'medium', 'lexicographic', 'stop')],
    sparse: [N, A(...MISSING_ORDERED)],
  }),
  row('user.firstName == user.lastName', 34, {
    populated: [N, D(OKTA.helpEquality)],
    contrasting: [M, D(OKTA.helpEquality)],
    sparse: [N, D(OKTA.helpEquality)],
  }),
];

const booleans: ConformanceRow[][] = [
  row('user.hasBadge', 25, {
    populated: [M, D(OKTA.hasBadge)],
    contrasting: [N, D(OKTA.hasBadge)],
    sparse: [N, A(...MISSING_TRUTH)],
  }),
  row('user.isContractor == true', 26, {
    populated: [N, D(OKTA.booleanConstant)],
    contrasting: [M, D(OKTA.booleanConstant)],
    sparse: [N, NULL_EQ],
  }),
  row('user.isContractor == "true"', 27, {
    populated: [N, A(...TYPES)],
    contrasting: [N, S('mixed-type-comparison', 'medium', ...TYPES)],
    sparse: [N, NULL_EQ],
  }),
  row('!user.isContractor', 28, {
    populated: [M, D(OKTA.notContractor)],
    contrasting: [N, D(OKTA.notContractor)],
    sparse: [N, NEGATED_NULL],
  }),
  row('! user.isContractor', 29, {
    populated: [M, D(OKTA.helpNotSpaced)],
    contrasting: [N, D(OKTA.helpNotSpaced)],
    sparse: [N, NEGATED_NULL],
  }),
  row('not user.isContractor', 30, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('NOT user.isContractor', 31, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('!user.department', 32, {
    populated: [R('negation-operand-type'), W('non-boolean-truth')],
    contrasting: [R('negation-operand-type'), W('non-boolean-truth')],
    sparse: [N, NEGATED_NULL],
  }),
  row('!(user.department == "Sales")', 33, {
    populated: [N, D(OKTA.notOperator)],
    contrasting: [M, D(OKTA.notOperator)],
    sparse: [M, D(OKTA.notOperator)],
  }),
  row('!user.countryCode', undefined, {
    populated: [R('negation-operand-type'), W('non-boolean-truth')],
    sparse: [N, NEGATED_NULL],
  }),
  row('!user.countryCode AND true', undefined, {
    populated: [R('negation-operand-type'), W('non-boolean-truth')],
    sparse: [N, A(...MISSING_TRUTH)],
  }),
  row('!user.countryCode OR true', undefined, {
    populated: [R('may-throw'), W('non-boolean-truth')],
    sparse: [R('may-throw'), W('null-negation')],
  }),
  row('!(!user.countryCode)', undefined, {
    populated: [R('negation-operand-type'), W('non-boolean-truth')],
    sparse: [R('may-throw'), W('null-negation')],
  }),
  row('!user.countryCode ? false : true', undefined, {
    populated: [R('negation-operand-type'), W('non-boolean-truth')],
    sparse: [R('may-throw'), W('null-negation')],
  }),
  row('true OR !user.countryCode', undefined, {
    populated: [M, S('short-circuit', 'low', 'short-circuit', 'eager')],
    sparse: [M, S('short-circuit', 'low', 'short-circuit', 'eager')],
  }),
  row('user.isContractor OR true', undefined, {
    populated: [M, D(OKTA.helpBoolean)],
    contrasting: [M, D(OKTA.helpBoolean)],
    sparse: [R('may-throw'), W('non-boolean-truth')],
  }),
  row('user.isContractor ? false : true', undefined, {
    populated: [M, D(OKTA.ternary)],
    contrasting: [N, D(OKTA.ternary)],
    sparse: [R('may-throw'), W('non-boolean-truth')],
  }),
  row('user.isContractor AND true', undefined, {
    populated: [N, D(OKTA.helpBoolean)],
    contrasting: [M, D(OKTA.helpBoolean)],
    sparse: [N, A(...MISSING_TRUTH)],
  }),
  row('true OR user.isContractor', undefined, {
    populated: [M, D(OKTA.helpBoolean)],
    sparse: [M, S('short-circuit', 'low', 'short-circuit', 'eager')],
  }),
  row('user.isContractor OR user.department == "Sales"', undefined, {
    partial: [R('may-throw'), W('non-boolean-truth')],
  }),
  row('user.isContractor AND user.department == "Sales"', undefined, {
    partial: [N, A(...MISSING_TRUTH)],
  }),
  row('user.department == "Sales" OR user.isContractor', undefined, {
    partial: [M, S('short-circuit', 'low', 'short-circuit', 'eager')],
  }),
  row('user.department AND true', undefined, {
    populated: [R('not-a-boolean'), W('non-boolean-truth')],
    sparse: [N, A(...MISSING_TRUTH)],
  }),
  row('user.level OR false', undefined, {
    populated: [R('not-a-boolean'), W('non-boolean-truth')],
    sparse: [N, A(...MISSING_TRUTH)],
  }),
  row('!(user.level AND true)', undefined, {
    populated: [R('not-a-boolean'), W('non-boolean-truth')],
    sparse: [R('may-throw'), W('non-boolean-truth')],
  }),
  row('user.department AND true OR true', undefined, {
    populated: [R('may-throw'), W('non-boolean-truth')],
    sparse: [R('may-throw'), W('non-boolean-truth')],
  }),
  row('(user.level AND true) ? true : true', undefined, {
    populated: [R('may-throw'), W('non-boolean-truth')],
    sparse: [R('may-throw'), W('non-boolean-truth')],
  }),
  row('"x" OR false OR true', undefined, {
    populated: [R('may-throw'), W('non-boolean-truth')],
  }),
  row('user.favoriteColors OR true', undefined, {
    populated: [R('may-throw'), W('non-boolean-truth')],
    sparse: [R('may-throw'), W('non-boolean-truth')],
  }),
  row('user.level ? true : true', undefined, {
    populated: [R('may-throw'), W('non-boolean-truth')],
    sparse: [R('may-throw'), W('non-boolean-truth')],
  }),
  row('user.department > 5 OR true', undefined, {
    populated: [R('may-throw'), W('mixed-type-comparison')],
    sparse: [R('may-throw'), W('null-ordering')],
  }),
  row('user.hasBadge > false OR true', undefined, {
    populated: [R('may-throw'), W('mixed-type-comparison')],
    sparse: [R('may-throw'), W('null-ordering')],
  }),
  row('user.department > 5 AND false', undefined, {
    populated: [N, A('false', 'stop')],
    sparse: [N, A(...MISSING_ORDERED)],
  }),
  row('!((user.department > 5 OR !user.countryCode) AND false)', undefined, {
    populated: [R('may-throw'), W('mixed-type-comparison')],
    sparse: [R('may-throw'), W('null-ordering')],
    partial: [R('may-throw'), W('mixed-type-comparison')],
  }),
  row('user.department > null OR true', undefined, {
    populated: [R('may-throw'), W('null-ordering')],
  }),
  row('user.countryCode == null OR false', undefined, {
    populated: [N, D(OKTA.nullCheck)],
    sparse: [M, D(OKTA.nullCheck)],
  }),
  row('!(user.countryCode != "US")', undefined, {
    populated: [M, D(OKTA.equalityNote)],
    contrasting: [N, D(OKTA.equalityNote)],
    sparse: [N, NULL_EQ],
  }),
  row('(user.countryCode ?: "") == "" OR false', undefined, {
    populated: [N, D(OKTA.elvis)],
    sparse: [M, D(OKTA.elvis)],
  }),
  row('user.countryCode > "A" OR user.department == "Sales"', undefined, {
    populated: [M, S('string-ordering', 'medium', 'lexicographic', 'stop')],
    partial: [R('may-throw'), W('null-ordering')],
  }),
];

const connectives: ConformanceRow[][] = [
  row('user.department eq "Sales"', 35, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('user.salary gt 5', 36, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [M, SPEL_SYNTAX],
    sparse: [N, MISSING_ORDERED_OR_REFUSED],
  }),
  row('user.department === "Sales"', 37, {
    populated: [R('strict-equality'), NOT_SPEL],
    contrasting: [R('strict-equality'), NOT_SPEL],
    sparse: [R('strict-equality'), NOT_SPEL],
  }),
  row('user.department !== "Sales"', undefined, {
    populated: [R('strict-equality'), NOT_SPEL],
    sparse: [R('strict-equality'), NOT_SPEL],
  }),
  row('true OR user.department === "Sales"', undefined, {
    populated: [R('strict-equality'), NOT_SPEL],
  }),
  row('user.department = "Sales"', 38, { populated: [R('parse-error'), D(OKTA.helpAssignment)] }),
  row('user.department == "Sales" AND user.city == "San Francisco"', 39, {
    populated: [M, D(OKTA.helpBoolean)],
    contrasting: [N, D(OKTA.helpBoolean)],
    sparse: [N, D(OKTA.helpBoolean)],
  }),
  row('user.department == "Sales" and user.city == "San Francisco"', 40, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('user.department == "Sales" && user.city == "San Francisco"', 41, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('user.department == "Sales" OR user.department == "engineering"', 42, {
    populated: [M, D(OKTA.helpBoolean)],
    contrasting: [N, S('case-sensitivity', 'medium', ...CASE)],
    sparse: [N, D(OKTA.helpBoolean)],
  }),
  row('user.department == "Sales" or user.department == "x"', 43, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('user.department == "Sales" || user.department == "x"', 44, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('user.salary > 1000000 AND !user.isContractor', 45, {
    populated: [M, D(OKTA.salaryCompound)],
    contrasting: [N, D(OKTA.salaryCompound)],
    sparse: [N, A(...MISSING_ORDERED)],
  }),
  row(
    'user.department == "Sales" OR user.department == "engineering" AND user.city == "Nowhere"',
    46,
    {
      populated: [M, S('precedence', 'medium', 'spel-precedence', 'left-to-right')],
      contrasting: [N, A('spel-precedence', 'left-to-right', ...CASE)],
      sparse: [N, A('spel-precedence', 'left-to-right')],
    },
  ),
  row(
    '(user.department == "Sales" OR user.department == "engineering") AND user.city == "Berlin"',
    47,
    {
      populated: [N, D(OKTA.helpBoolean)],
      contrasting: [N, S('case-sensitivity', 'medium', ...CASE)],
      sparse: [N, D(OKTA.helpBoolean)],
    },
  ),
  row('user.department == "Sales"\n  AND\n\tuser.city == "San Francisco"', 48, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('user.salary > 100 OR user.department == "Sales"', undefined, {
    populated: [M, D(OKTA.helpBoolean)],
    contrasting: [M, D(OKTA.helpBoolean)],
    sparse: [N, A(...MISSING_ORDERED)],
  }),
];

const lexical: ConformanceRow[][] = [
  row('user.department ==\u00a0"Sales"', 49, {
    populated: [R('unsupported-node'), W('spel-syntax')],
  }),
  row('user.department == "Sales" foo', 50, {
    populated: [R('unsupported-node'), W('spel-syntax')],
  }),
  row('user.department == "Sales";', 51, {
    populated: [R('semicolon'), NOT_SPEL],
    contrasting: [R('semicolon'), NOT_SPEL],
    sparse: [R('semicolon'), NOT_SPEL],
  }),
  row('false AND user.department == "Sales";', undefined, {
    populated: [R('semicolon'), NOT_SPEL],
  }),
  row('user.department == "Sales",', undefined, {
    populated: [R('stray-comma'), NOT_SPEL],
    sparse: [R('stray-comma'), NOT_SPEL],
  }),
  row('user.department == "Sales")', 52, { populated: [R('parse-error'), D(OKTA.helpSyntax)] }),
  row('user.department == "Sales', 53, { populated: [R('parse-error'), D(OKTA.helpSyntax)] }),
  row('user.department == "Sales", user.city == "x"', 54, {
    populated: [R('unsupported-node'), W('spel-syntax')],
  }),
  row('user.department == "A\\B"', 55, {
    populated: [N, D(OKTA.backslash)],
    contrasting: [N, D(OKTA.backslash)],
    sparse: [N, NULL_EQ],
  }),
  row("user.lastName == 'O''Brien'", 56, {
    populated: [N, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('user.department == \'say "hi"\'', 57, {
    populated: [N, D(OKTA.quoteStyles)],
    contrasting: [N, D(OKTA.quoteStyles)],
    sparse: [N, NULL_EQ],
  }),
  row('user.isContractor == TRUE', 58, {
    populated: [N, SPEL_SYNTAX],
    contrasting: [M, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('user.costCenter == NULL', 59, {
    populated: [N, D(OKTA.arraysSizeNull)],
    contrasting: [N, D(OKTA.arraysSizeNull)],
    sparse: [M, D(OKTA.arraysSizeNull)],
  }),
  row('user.level > -1', 60, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [M, SPEL_SYNTAX],
    sparse: [N, MISSING_ORDERED_OR_REFUSED],
  }),
  row('user.level == 5L', 61, { populated: [R('parse-error'), W('spel-syntax')] }),
  row('user.level == 0x5', 62, { populated: [R('parse-error'), W('spel-syntax')] }),
  row('user.salary > 1e3', 63, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [M, SPEL_SYNTAX],
    sparse: [N, MISSING_ORDERED_OR_REFUSED],
  }),
  row('true', 182, { populated: [M, S('constant-condition', 'low', ...UNLISTED)] }),
  row('"Sales"', 183, { populated: [R('not-a-boolean'), D(OKTA.helpBooleanResult)] }),
  row('user.department', 184, {
    populated: [R('not-a-boolean'), D(OKTA.helpBooleanResult)],
    sparse: [N, MISSING_TRUTH_OR_REFUSED],
  }),
  row('   ', 185, { populated: [R('empty'), D(OKTA.helpSyntax)] }),
];

const conditionals: ConformanceRow[][] = [
  row('user.department == "Sales" ? true : false', 64, {
    populated: [M, D(OKTA.ternary)],
    contrasting: [N, D(OKTA.ternary)],
    sparse: [N, D(OKTA.ternary)],
  }),
  row('(user.department == "Sales" ? "a" : "b") == "a"', 65, {
    populated: [M, D(OKTA.ternary)],
    contrasting: [N, D(OKTA.ternary)],
    sparse: [N, D(OKTA.ternary)],
  }),
  row(
    'user.employeeNumber != "" AND user.employeeNumber != null ? user.employeeNumber : user.nickName',
    66,
    {
      populated: [R('not-a-boolean'), D(OKTA.helpBooleanResult)],
      sparse: [N, MISSING_TRUTH_OR_REFUSED],
    },
  ),
  row('(user.nickName ?: user.firstName) == "F"', 67, {
    populated: [M, D(OKTA.elvis)],
    contrasting: [N, D(OKTA.elvis)],
    sparse: [M, D(OKTA.elvis)],
  }),
  row('user.nickName ?: user.firstName == "F"', 68, {
    populated: [M, A('spel-precedence', 'left-to-right')],
    contrasting: [R('not-a-boolean'), W('precedence')],
    sparse: [M, A('spel-precedence', 'left-to-right')],
  }),
  row('(user.nickName ?: "x") == "x"', undefined, {
    populated: [M, D(OKTA.elvis)],
    contrasting: [N, D(OKTA.elvis)],
    sparse: [M, D(OKTA.elvis)],
  }),
];

const concatenation: ConformanceRow[][] = [
  row('user.firstName + " " + user.lastName == "F L"', 99, {
    populated: [M, D(OKTA.concatSpace)],
    contrasting: [N, D(OKTA.concatSpace)],
    sparse: [M, D(OKTA.concatSpace)],
  }),
  // Read as empty text, the missing nickname makes "F" and the rule match; read as "null", not.
  row('user.firstName + user.nickName == "F"', 100, {
    populated: [M, D(OKTA.concat)],
    contrasting: [N, D(OKTA.concat)],
    sparse: [R('concat-non-string'), W('null-in-function')],
  }),
  row('user.firstName + user.level == "F5"', 101, {
    populated: [R('concat-non-string'), W('mixed-type-comparison')],
    contrasting: [N, A('text-conversion', 'stop')],
    sparse: [N, A('text-conversion', 'empty-text', 'stop')],
  }),
  row('user.countryCode + "x" == "x" OR true', undefined, {
    populated: [M, D(OKTA.concat)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('user.level + 1 > 5', 176, { populated: [R('concat-non-string'), W('spel-syntax')] }),
  row('user.level * 2 > 5', 177, { populated: [R('unsupported-operator'), W('spel-syntax')] }),
  row('user.level % 2 == 1', 178, { populated: [R('unsupported-operator'), W('spel-syntax')] }),
  row('-user.level < 0', 179, { populated: [R('unsupported-operator'), W('spel-syntax')] }),
];

const sources: ConformanceRow[][] = [
  row('user.status == "ACTIVE"', 156, { populated: [R('top-level-field'), D(OKTA.oieStatus)] }),
  row('user["status"] == "ACTIVE"', undefined, {
    populated: [R('top-level-field'), D(OKTA.oieStatus)],
  }),
  row('true OR user.status == "ACTIVE"', undefined, {
    populated: [R('top-level-field'), D(OKTA.oieStatus)],
  }),
  row('user.status == "ACTIVE" AND false', undefined, {
    populated: [R('top-level-field'), D(OKTA.oieStatus)],
  }),
  row('user.status == "ACTIVE" OR user.department == "Sales"', undefined, {
    populated: [R('top-level-field'), D(OKTA.oieStatus)],
  }),
  row('user.id == "00uFAKEA"', 157, { populated: [R('top-level-field'), W('top-level-read')] }),
  row('user.department == "Sales" OR user.id == "x"', undefined, {
    populated: [R('top-level-field'), W('top-level-read')],
  }),
  row('user.created > "2019-01-01"', 158, {
    populated: [R('top-level-field'), W('top-level-read')],
  }),
  row('user.lastLogin != null', 159, { populated: [R('top-level-field'), W('top-level-read')] }),
  row('user.type == "x" OR true', undefined, {
    populated: [R('field-not-fetched'), W('top-level-read')],
  }),
  row('true OR user.credentials == null', undefined, {
    populated: [R('field-not-fetched'), W('top-level-read')],
  }),
  row('user.profile.department == "Sales"', 160, {
    populated: [R('unsupported-node'), W('top-level-read')],
  }),
  row('user.customThing == "x"', 161, {
    populated: [N, S('unknown-attribute', 'medium', ...UNLISTED)],
    contrasting: [N, S('unknown-attribute', 'medium', ...UNLISTED)],
    sparse: [N, S('unknown-attribute', 'medium', ...UNLISTED)],
  }),
  row('user["department"] == "Sales"', 162, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('appuser.department == "Sales"', 163, {
    populated: [R('unsupported-node'), D(OKTA.helpAppAttributes)],
  }),
  row('active_directory.managerUpn == "x@example.com"', 164, {
    populated: [R('unsupported-node'), D(OKTA.helpAppAttributes)],
  }),
  row('org.name == "x"', 171, { populated: [R('unsupported-node'), D(OKTA.helpUserAndGroup)] }),
  row('Arrays.contains(session.amr, "mfa")', 172, {
    populated: [R('unsupported-node'), D(OKTA.helpUserAndGroup)],
  }),
  row('user?.department == "Sales"', 173, {
    populated: [M, SPEL_SYNTAX],
    contrasting: [N, SPEL_SYNTAX],
    sparse: [N, SPEL_SYNTAX],
  }),
  row('user.department instanceof T(String)', 174, {
    populated: [R('unsupported-node'), W('spel-syntax')],
  }),
  row('user.level between {1, 10}', 175, {
    populated: [R('unsupported-node'), W('spel-syntax')],
  }),
  row("Arrays.size(user.favoriteColors.?[#this == 'blue']) > 0", 180, {
    populated: [R('unsupported-node'), W('spel-syntax')],
  }),
  row('department == "Sales"', 181, { populated: [R('unsupported-node'), W('spel-syntax')] }),
];

/** Every operator, literal, syntax and source row. */
export const OPERATOR_ROWS: readonly ConformanceRow[] = [
  ...comparisons,
  ...booleans,
  ...connectives,
  ...lexical,
  ...conditionals,
  ...concatenation,
  ...sources,
].flat();
