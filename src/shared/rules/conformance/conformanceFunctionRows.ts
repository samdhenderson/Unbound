/**
 * @module shared/rules/conformance/conformanceFunctionRows
 * @description Conformance rows for the String, Arrays, group and account functions, the CSV list
 * form and the `matches` operator. See docs/rule-expression.md, "Conformance corpus".
 */
import {
  CASE,
  MISSING_LIST,
  MISSING_TO_PREDICATE,
  MISSING_TO_VALUE,
  OKTA,
  PATTERN,
  TYPES,
  UNLISTED,
} from './conformanceCitations';
import {
  MATCH as M,
  NO_MATCH as N,
  agreed as A,
  documented as D,
  refused as R,
  unknownFn as U,
  row,
  suspect as S,
  withheld as W,
  type ConformanceRow,
} from './conformanceTypes';

/** A value-returning String function given a missing value, compared with `==`. */
const MISSING_VALUE = A(...MISSING_TO_VALUE);
const MISSING_LIST_AGREED = A(...MISSING_LIST);
const NOT_LISTED_FN = S('undocumented-function', 'medium', ...UNLISTED);
const SHORT_CIRCUIT = S('short-circuit', 'low', 'short-circuit', 'eager');

const strings: ConformanceRow[][] = [
  row(
    "String.toLowerCase(user.countryCode) == 'us' OR String.toLowerCase(user.countryCode) == 'uk'",
    5,
    {
      populated: [M, D(OKTA.toLowerCase)],
      contrasting: [N, D(OKTA.toLowerCase)],
      sparse: [N, MISSING_VALUE],
    },
  ),
  row('String.stringContains(user.department, "Sales")', 69, {
    populated: [M, D(OKTA.helpStringContains)],
    contrasting: [N, D(OKTA.helpStringContains)],
    sparse: [N, A(...MISSING_TO_PREDICATE)],
  }),
  row('String.stringContains(user.department, "sales")', 70, {
    populated: [N, S('case-sensitivity', 'medium', ...CASE)],
    contrasting: [N, A(...CASE)],
    sparse: [N, A(...MISSING_TO_PREDICATE)],
  }),
  row('String.stringContains(user.email, "@example.com")', 71, {
    populated: [M, D(OKTA.emailContains)],
    contrasting: [N, D(OKTA.emailContains)],
    sparse: [M, D(OKTA.emailContains)],
  }),
  row('String.stringContains("Sales,Marketing", user.department)', 72, {
    populated: [M, D(OKTA.stringContains)],
    contrasting: [N, D(OKTA.stringContains)],
    // Read as empty text, the search is "", which every text contains.
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('!String.stringContains(user.department, "Sales")', 73, {
    populated: [N, D(OKTA.notOperator)],
    contrasting: [M, D(OKTA.notOperator)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.startsWith(user.title, "VP")', 74, {
    populated: [M, D(OKTA.startsWith)],
    contrasting: [N, D(OKTA.startsWith)],
    sparse: [N, A(...MISSING_TO_PREDICATE)],
  }),
  row('!String.startsWith(user.title, "VP")', 75, {
    populated: [N, D(OKTA.startsWith)],
    contrasting: [M, D(OKTA.startsWith)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.endsWith(user.email, "example.com")', 76, {
    populated: [M, NOT_LISTED_FN],
    contrasting: [N, NOT_LISTED_FN],
    sparse: [M, NOT_LISTED_FN],
  }),
  row('String.toLowerCase(user.department) == "sales"', 77, {
    populated: [M, D(OKTA.toLowerCase)],
    contrasting: [N, D(OKTA.toLowerCase)],
    sparse: [N, MISSING_VALUE],
  }),
  row('String.toUpperCase(user.department) == "SALES"', 78, {
    populated: [M, D(OKTA.toUpperCase)],
    contrasting: [N, D(OKTA.toUpperCase)],
    sparse: [N, MISSING_VALUE],
  }),
  row('String.toUpperCase(null) == "X"', 79, {
    populated: [N, MISSING_VALUE],
  }),
  row('String.len(user.department) > 3', 80, {
    populated: [M, D(OKTA.len)],
    contrasting: [M, D(OKTA.len)],
    sparse: [N, MISSING_VALUE],
  }),
  // Read as empty text, a missing value has length 0 and the rule matches.
  row('String.len(user.costCenter) == 0', 81, {
    populated: [M, D(OKTA.len)],
    contrasting: [N, D(OKTA.len)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.len(null) == 0', 82, { populated: [R('may-throw'), W('null-in-function')] }),
  row('String.substring(user.department, 0, 2) == "Sa"', 83, {
    populated: [M, D(OKTA.substring)],
    contrasting: [N, D(OKTA.substring)],
    sparse: [N, MISSING_VALUE],
  }),
  row('String.substring(user.department, 0, 50) == "Sa"', 84, {
    populated: [N, A('clamped-range', 'stop')],
    contrasting: [N, A('clamped-range', 'stop')],
    sparse: [N, MISSING_VALUE],
  }),
  row('String.substringBefore(user.email, "@") == "ada"', 85, {
    populated: [M, D(OKTA.substringBefore)],
    contrasting: [N, D(OKTA.substringBefore)],
    sparse: [N, D(OKTA.substringBefore)],
  }),
  row('String.substringAfter(user.email, "@") == "example.com"', 86, {
    populated: [M, D(OKTA.substringAfter)],
    contrasting: [N, D(OKTA.substringAfter)],
    sparse: [M, D(OKTA.substringAfter)],
  }),
  row('String.substringAfter(user.department, "@") == ""', 87, {
    populated: [R('separator-not-found'), W('substring-not-found')],
    contrasting: [R('separator-not-found'), W('substring-not-found')],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.substringBefore(user.department, "@") == "Sales"', 88, {
    populated: [R('separator-not-found'), W('substring-not-found')],
    contrasting: [N, A('value-when-not-found', 'null', 'stop')],
    sparse: [N, MISSING_VALUE],
  }),
  row('String.substringAfter(user.department, "#") == "x" OR true', undefined, {
    populated: [M, S('substring-not-found', 'medium', 'value-when-not-found', 'stop')],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.append(user.firstName, user.lastName) == "FL"', 89, {
    populated: [M, D(OKTA.append)],
    contrasting: [N, D(OKTA.append)],
    sparse: [M, D(OKTA.append)],
  }),
  row('String.join(".", user.firstName, user.lastName) == "F.L"', 90, {
    populated: [M, D(OKTA.join)],
    contrasting: [N, D(OKTA.join)],
    sparse: [M, D(OKTA.join)],
  }),
  row('String.removeSpaces(user.city) == "SanFrancisco"', 91, {
    populated: [M, D(OKTA.removeSpaces)],
    contrasting: [N, D(OKTA.removeSpaces)],
    sparse: [N, MISSING_VALUE],
  }),
  row('String.replace(user.city, "San ", "") == "Francisco"', 92, {
    populated: [M, D(OKTA.replace)],
    contrasting: [N, D(OKTA.replace)],
    sparse: [N, MISSING_VALUE],
  }),
  // Read as a pattern, "." removes every character, so the dashed number no longer equals itself.
  row('String.replace(user.primaryPhone, ".", "") == "555-123-4567"', 93, {
    populated: [N, A('literal-target', 'regex-target')],
    contrasting: [M, S('replace-target', 'medium', 'literal-target', 'regex-target')],
    sparse: [N, MISSING_VALUE],
  }),
  row('String.replaceFirst(user.city, "San", "S") == "S Francisco"', 94, {
    populated: [M, A('literal-target', 'regex-target')],
    contrasting: [N, A('literal-target', 'regex-target')],
    sparse: [N, MISSING_VALUE],
  }),
  row('String.stringSwitch(user.department, "other", "Sales", "s") == "s"', 95, {
    populated: [M, D(OKTA.stringSwitch)],
    contrasting: [N, D(OKTA.stringSwitch)],
    sparse: [N, MISSING_VALUE],
  }),
  row('String.trim(user.department) == "Sales"', 96, {
    populated: [U('String.trim'), W('undocumented-function')],
  }),
  row('toLowerCase(user.department) == "sales"', 97, {
    populated: [M, D(OKTA.deprecatedToLowerCase)],
    contrasting: [N, D(OKTA.deprecatedToLowerCase)],
    sparse: [N, MISSING_VALUE],
  }),
  row('substringBefore(user.email, \'@\') == "ada"', 98, {
    populated: [M, D(OKTA.deprecatedSubstringBefore)],
    contrasting: [N, D(OKTA.deprecatedSubstringBefore)],
    sparse: [N, D(OKTA.deprecatedSubstringBefore)],
  }),
  row('user.email.contains("@example.com")', 102, {
    populated: [R('unknown-fn'), W('undocumented-function')],
  }),
  row('user.department.toLowerCase() == "sales"', 103, {
    populated: [R('unknown-fn'), W('undocumented-function')],
  }),
  row('user.department.equalsIgnoreCase("sales")', 104, {
    populated: [R('unknown-fn'), W('undocumented-function')],
  }),
  row('String.startsWith(user.level, "4") OR true', undefined, {
    populated: [R('may-throw'), W('mixed-type-comparison')],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.substring(user.department, 0, 99) == "x" OR true', undefined, {
    populated: [R('may-throw'), W('substring-bounds')],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
];

const missingInOr: ConformanceRow[][] = [
  row('String.toLowerCase(user.countryCode) == "us"', undefined, {
    populated: [M, D(OKTA.toLowerCase)],
    contrasting: [N, D(OKTA.toLowerCase)],
    sparse: [N, MISSING_VALUE],
  }),
  row('String.toLowerCase(user.countryCode) == "us" OR user.department == "Sales"', undefined, {
    populated: [M, D(OKTA.toLowerCase)],
    contrasting: [N, D(OKTA.toLowerCase)],
    sparse: [N, MISSING_VALUE],
    partial: [R('may-throw'), W('null-in-function')],
  }),
  row('user.department == "Sales" OR String.toLowerCase(user.countryCode) == "us"', undefined, {
    populated: [M, D(OKTA.toLowerCase)],
    contrasting: [N, D(OKTA.toLowerCase)],
    sparse: [N, MISSING_VALUE],
    partial: [M, SHORT_CIRCUIT],
  }),
  row(
    'String.toLowerCase(user.countryCode) == "us" AND user.department == "Engineering"',
    undefined,
    {
      populated: [N, D(OKTA.toLowerCase)],
      partial: [N, A(...MISSING_TO_VALUE)],
    },
  ),
  row(
    '!(String.toLowerCase(user.countryCode) == "us" AND user.department == "Engineering")',
    undefined,
    {
      populated: [M, D(OKTA.toLowerCase)],
      partial: [R('may-throw'), W('null-in-function')],
    },
  ),
  row('String.len(user.countryCode) > 3 ? true : true', undefined, {
    populated: [M, D(OKTA.len)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.stringContains(user.title, "Intern")', undefined, {
    populated: [N, D(OKTA.stringContains)],
    sparse: [N, A(...MISSING_TO_PREDICATE)],
  }),
  row('!String.stringContains(user.title, "Intern")', undefined, {
    populated: [M, D(OKTA.notOperator)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('!String.startsWith(user.title, "In")', undefined, {
    populated: [M, D(OKTA.startsWith)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('!String.endsWith(user.title, "rn")', undefined, {
    populated: [M, NOT_LISTED_FN],
    contrasting: [M, NOT_LISTED_FN],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.startsWith(user.title, "In") OR user.department == "Sales"', undefined, {
    populated: [M, D(OKTA.startsWith)],
    partial: [R('may-throw'), W('null-in-function')],
  }),
  row('String.stringContains(user.title, "Intern") AND user.department == "Sales"', undefined, {
    populated: [N, D(OKTA.stringContains)],
    partial: [N, A(...MISSING_TO_PREDICATE)],
  }),
  row('user.favoriteColors[0] == "a" OR user.department == "Sales"', undefined, {
    populated: [M, D(OKTA.arrayElement)],
    partial: [R('may-throw'), W('null-in-function')],
  }),
  row('user.countryCode + "x" == "x" OR user.department == "Sales"', undefined, {
    partial: [R('may-throw'), W('null-in-function')],
  }),
];

const arrays: ConformanceRow[][] = [
  row("Arrays.contains({'us','uk'}, String.toLowerCase(user.countryCode))", 2, {
    populated: [M, D(OKTA.arraysContains)],
    contrasting: [N, D(OKTA.arraysContains)],
    sparse: [N, MISSING_VALUE],
  }),
  row(
    "user.countryCode != null AND Arrays.contains({'us','uk'}, String.toLowerCase(user.countryCode))",
    3,
    {
      populated: [M, D(OKTA.arraysContains)],
      contrasting: [N, D(OKTA.arraysContains)],
      sparse: [N, D(OKTA.nullCheck)],
    },
  ),
  row("Arrays.contains({'us','uk'}, String.toLowerCase(user.countryCode ?: ''))", 4, {
    populated: [M, D(OKTA.elvis)],
    contrasting: [N, D(OKTA.elvis)],
    sparse: [N, D(OKTA.elvis)],
  }),
  row('Arrays.contains(user.favoriteColors, "blue")', 108, {
    populated: [M, D(OKTA.arraysContainsAllowed)],
    contrasting: [N, D(OKTA.arraysContainsAllowed)],
    sparse: [N, MISSING_LIST_AGREED],
  }),
  row('!Arrays.contains(user.favoriteColors, "blue")', 109, {
    populated: [N, D(OKTA.arraysContainsAllowed)],
    contrasting: [M, D(OKTA.arraysContainsAllowed)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('Arrays.contains({"Sales","Marketing"}, user.department)', 111, {
    populated: [M, D(OKTA.arraysContains)],
    contrasting: [N, D(OKTA.arraysContains)],
    sparse: [N, A(...MISSING_LIST)],
  }),
  row('Arrays.contains(user.nums, 10)', 112, {
    populated: [M, D(OKTA.arraysContains)],
    contrasting: [N, D(OKTA.arraysContains)],
    sparse: [N, MISSING_LIST_AGREED],
  }),
  row('Arrays.contains(user.nums, "10")', 113, {
    populated: [N, S('mixed-type-comparison', 'medium', ...TYPES)],
    contrasting: [N, A(...TYPES)],
    sparse: [N, MISSING_LIST_AGREED],
  }),
  row('Arrays.contains(user.favoriteColors, "BLUE")', undefined, {
    populated: [N, S('case-sensitivity', 'medium', ...CASE)],
    contrasting: [N, A(...CASE)],
    sparse: [N, MISSING_LIST_AGREED],
  }),
  row('Arrays.contains(["Sales","Marketing"], user.department)', 114, {
    populated: [R('unsupported-node'), W('spel-syntax')],
  }),
  row('Arrays.size(user.favoriteColors) > 0', 116, {
    populated: [M, D(OKTA.arraysSize)],
    contrasting: [M, D(OKTA.arraysSize)],
    sparse: [N, D(OKTA.arraysSizeNull)],
  }),
  row('Arrays.size(user.nums) == 0', 117, {
    populated: [N, D(OKTA.arraysSize)],
    contrasting: [M, D(OKTA.arraysSize)],
    sparse: [M, D(OKTA.arraysSizeNull)],
  }),
  row('Arrays.size(user.favoriteColors) == 0', undefined, {
    populated: [N, D(OKTA.arraysSize)],
    sparse: [M, D(OKTA.arraysSizeNull)],
  }),
  row('Arrays.size(NULL) == 0', 118, { populated: [M, D(OKTA.arraysSizeNull)] }),
  row('Arrays.size(null) == 0', undefined, { populated: [M, D(OKTA.arraysSizeNull)] }),
  row('Arrays.isEmpty(user.nums)', 119, {
    populated: [N, D(OKTA.arraysIsEmpty)],
    contrasting: [M, D(OKTA.arraysIsEmpty)],
    sparse: [M, D(OKTA.arraysIsEmptyNull)],
  }),
  row('!Arrays.isEmpty(user.favoriteColors)', 120, {
    populated: [M, D(OKTA.arraysIsEmpty)],
    contrasting: [M, D(OKTA.arraysIsEmpty)],
    sparse: [N, D(OKTA.arraysIsEmptyNull)],
  }),
  row('Arrays.isEmpty(user.favoriteColors)', undefined, {
    populated: [N, D(OKTA.arraysIsEmpty)],
    sparse: [M, D(OKTA.arraysIsEmptyNull)],
  }),
  row('!(Arrays.size(user.favoriteColors) > 0)', undefined, {
    populated: [N, D(OKTA.arraysSize)],
    sparse: [M, D(OKTA.arraysSizeNull)],
  }),
  row('Arrays.isEmpty(NULL)', 121, { populated: [M, D(OKTA.arraysIsEmptyNull)] }),
  row('Arrays.isEmpty(null)', undefined, { populated: [M, D(OKTA.arraysIsEmptyNull)] }),
  row('Arrays.get(user.favoriteColors, 0) == "blue"', 122, {
    populated: [M, D(OKTA.arraysGet)],
    contrasting: [N, D(OKTA.arraysGet)],
    sparse: [N, A('null', 'stop')],
  }),
  row('user.favoriteColors[0] == "blue"', 123, {
    populated: [M, D(OKTA.arrayElement)],
    contrasting: [N, D(OKTA.arrayElement)],
    sparse: [N, A('null', 'stop')],
  }),
  row('{1, 2, 3}[0] == 1', 124, { populated: [M, D(OKTA.arrayElement)] }),
  row('user.favoriteColors[5] == "blue"', 125, {
    populated: [N, A('null', 'stop')],
    contrasting: [N, A('null', 'stop')],
    sparse: [N, A('null', 'stop')],
  }),
  row('user.favoriteColors[9] == "a" AND true', undefined, {
    populated: [N, A('null', 'stop')],
    sparse: [N, A('null', 'stop')],
  }),
  row('user.favoriteColors[9] == "a" OR true', undefined, {
    populated: [R('may-throw'), W('index-out-of-range')],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('Arrays.get(user.favoriteColors, 9) == "a" OR true', undefined, {
    populated: [R('may-throw'), W('index-out-of-range')],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('Arrays.toCsvString(user.favoriteColors) == "blue,red"', 126, {
    populated: [M, D(OKTA.toCsvString)],
    contrasting: [N, D(OKTA.toCsvString)],
    sparse: [N, MISSING_VALUE],
  }),
  row('Arrays.size(Arrays.add(user.nums, 40)) > 0', 127, {
    populated: [M, D(OKTA.arraysAdd)],
    contrasting: [M, D(OKTA.arraysAdd)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('Arrays.contains(Arrays.flatten(user.nums, 40), 40)', 128, {
    populated: [M, D(OKTA.arraysFlatten)],
    contrasting: [M, D(OKTA.arraysFlatten)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('user.favoriteColors == "blue"', 129, {
    populated: [R('list-equality'), W('mixed-type-comparison')],
    contrasting: [R('list-equality'), W('mixed-type-comparison')],
    sparse: [N, D(OKTA.nullBlankSample)],
  }),
  row('user.favoriteColors == {"blue","red"}', 130, {
    populated: [R('list-equality'), W('mixed-type-comparison')],
    sparse: [R('list-equality'), W('mixed-type-comparison')],
  }),
  row('Arrays.contains(user.favoriteColors, "a") OR true', undefined, {
    populated: [M, D(OKTA.arraysContainsAllowed)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('!Arrays.contains({"a","b"}, user.countryCode)', undefined, {
    populated: [M, D(OKTA.arraysContains)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row(
    'Arrays.isEmpty(user.favoriteColors) OR Arrays.contains(user.favoriteColors, "blue")',
    undefined,
    {
      populated: [M, D(OKTA.arraysContainsAllowed)],
      contrasting: [N, D(OKTA.arraysContainsAllowed)],
      sparse: [M, SHORT_CIRCUIT],
    },
  ),
  row('Arrays.contains(user.favoriteColors, "blue") OR user.department == "Sales"', undefined, {
    populated: [M, D(OKTA.arraysContainsAllowed)],
    contrasting: [N, D(OKTA.arraysContainsAllowed)],
    sparse: [N, MISSING_LIST_AGREED],
  }),
];

/** Comma-separated text in an `Arrays.*` list slot, which Okta converts to a list. */
const csv: ConformanceRow[][] = [
  row("Arrays.contains('us,uk', String.toLowerCase(user.countryCode))", 1, {
    populated: [M, D(OKTA.csv)],
    contrasting: [N, D(OKTA.csv)],
    sparse: [N, MISSING_VALUE],
  }),
  // "us" is the first element, so trimming the space before "uk" changes nothing here.
  row("Arrays.contains('us, uk', String.toLowerCase(user.countryCode))", undefined, {
    populated: [M, D(OKTA.csv)],
    contrasting: [N, D(OKTA.csv)],
  }),
  row("Arrays.contains('Sales,Marketing', user.department)", undefined, {
    populated: [M, D(OKTA.csv)],
    contrasting: [N, D(OKTA.csv)],
    sparse: [N, MISSING_LIST_AGREED],
  }),
  // Okta's note covers text written in the call; an attribute's text may not be converted.
  row('Arrays.contains(user.department, "Sales")', 110, {
    populated: [R('csv-list'), W('csv-in-arrays')],
    contrasting: [N, A('csv-converted', 'stop')],
    sparse: [N, MISSING_LIST_AGREED],
  }),
  row("Arrays.size('a,b') == 2", undefined, {
    populated: [M, D(OKTA.csv)],
  }),
  // A quote, or a number Java may parse its own way, leaves the list open.
  row("Arrays.contains('it''s,x', \"x\")", undefined, {
    populated: [R('csv-list'), W('csv-in-arrays')],
  }),
  row('Arrays.contains(\'1e3,2\', "2")', undefined, {
    populated: [R('csv-list'), W('csv-in-arrays')],
  }),
  // Whether the elements are trimmed and read as numbers decides this one.
  row("Arrays.contains('10, 20, 30', 10)", 115, {
    populated: [R('csv-list'), W('csv-in-arrays')],
  }),
];

/** The deprecated `matches` operator, in three of Okta's rule samples. */
const matches: ConformanceRow[][] = [
  row('user.department matches "California-[a-zA-Z]+-Sales"', 105, {
    populated: [N, A(...PATTERN)],
    contrasting: [N, A(...PATTERN)],
    sparse: [N, A('false', 'stop')],
  }),
  row("user.title matches '(?i)engineer'", 106, {
    populated: [R('regex-match-mode'), W('matches-semantics')],
    contrasting: [M, A(...PATTERN)],
    sparse: [N, A('false', 'stop')],
  }),
  row('user.title MATCHES ".*VP.*"', 107, { populated: [R('unsupported-node'), W('spel-syntax')] }),
  // SpEL's relational level takes one operator, so its parser rejects the chain.
  row('user.department matches "S.*" == true', undefined, {
    populated: [R('chained-comparison'), W('spel-syntax')],
  }),
  row('(user.department matches "S.*") == true', undefined, {
    populated: [M, A(...PATTERN)],
    contrasting: [N, A(...PATTERN)],
  }),
  row('user.department matches "Sales"', undefined, {
    populated: [M, A(...PATTERN)],
    contrasting: [N, A(...PATTERN)],
    sparse: [N, A('false', 'stop')],
  }),
  row('user.department == "Sales" AND user.title matches "VP.*"', undefined, {
    populated: [M, A(...PATTERN)],
    contrasting: [N, A(...PATTERN)],
    sparse: [N, A('false', 'stop')],
  }),
];

/**
 * A missing value in a slot that is not the function's subject. Apache Commons Lang ignores a
 * `null` separator, replacement or key; `String.join` may skip a `null` item.
 */
const NULL_JOINED = A('null', 'empty-text', 'null-text', 'skips-null', 'stop');
const nullArgument: ConformanceRow[][] = [
  row('String.substringBefore(user.email, user.department) == "sparse@example.com"', undefined, {
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.substringAfter(user.email, user.department) == ""', undefined, {
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.replace(user.firstName, "F", user.department) == "F"', undefined, {
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.replaceFirst(user.firstName, "F", user.department) == "F"', undefined, {
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.stringSwitch("abc", "d", user.department, "X", "b", "Y") == "Y"', undefined, {
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.join(",", user.firstName, user.department) == "F"', undefined, {
    sparse: [R('may-throw'), W('null-in-function')],
  }),
  row('String.join(",", user.firstName, user.department) == "x"', undefined, {
    sparse: [N, NULL_JOINED],
  }),
  row('String.replace(user.firstName, "F", user.department) == "x"', undefined, {
    sparse: [N, A('null', 'empty-text', 'argument-ignored', 'stop')],
  }),
];

const outsideRules: ConformanceRow[][] = [
  row('Convert.toInt("2018") == user.yearJoined', 131, {
    populated: [U('Convert.toInt'), D(OKTA.convertRefused)],
  }),
  row('Convert.toNum(user.employeeNumber) > 100', 132, {
    populated: [U('Convert.toNum'), D(OKTA.rulesAllow)],
  }),
  row('Iso3166Convert.toAlpha2(user.countryCode) == "US"', 133, {
    populated: [U('Iso3166Convert.toAlpha2'), D(OKTA.rulesAllow)],
  }),
  row('Time.now() > user.hireDate', 134, { populated: [U('Time.now'), D(OKTA.timeRefused)] }),
  row('Time.fromIso8601ToUnix(user.hireDate + "T00:00:00.000Z") > "1500000000"', 135, {
    populated: [U('Time.fromIso8601ToUnix'), D(OKTA.timeRefused)],
  }),
  row('Groups.contains("OKTA", "Sales", 10) != null', 152, {
    populated: [U('Groups.contains'), D(OKTA.groupsClaimsOnly)],
  }),
  row('hasDirectoryUser()', 165, { populated: [U('hasDirectoryUser'), D(OKTA.helpAppAttributes)] }),
  row('hasDirectoryUser() ? findDirectoryUser().managerUpn == "x" : false', 166, {
    populated: [U('hasDirectoryUser'), D(OKTA.helpAppAttributes)],
  }),
  row('hasWorkdayUser()', 167, { populated: [U('hasWorkdayUser'), D(OKTA.helpAppAttributes)] }),
  row('getManagerUser("active_directory").firstName == "F"', 168, {
    populated: [R('unsupported-node'), D(OKTA.helpAppAttributes)],
  }),
  row('getAssistantUser("active_directory").firstName == "F"', 169, {
    populated: [R('unsupported-node'), D(OKTA.helpAppAttributes)],
  }),
  row('user.getLinkedObject("manager").lastName == "L"', 170, {
    populated: [R('unsupported-node'), W('undocumented-function')],
  }),
  row(
    "Arrays.size(user.getGroups({'group.profile.name': 'Sales', 'operator': 'EXACT'})) > 0",
    149,
    {
      populated: [U('user.getGroups'), W('allowed-in-rules')],
    },
  ),
  row(
    "Arrays.contains(user.getGroups({'group.type': {'OKTA_GROUP'}}).![name], \"Sales Team\")",
    150,
    {
      populated: [R('unsupported-node'), W('allowed-in-rules')],
    },
  ),
  row("user.isMemberOf({'group.id': {'00gFAKE1'}})", 151, {
    populated: [U('user.isMemberOf'), W('undocumented-function')],
  }),
  row('Arrays.size(getFilteredGroups({"00gFAKE1"}, "group.name", 40)) > 0', 153, {
    populated: [U('getFilteredGroups'), W('allowed-in-rules')],
  }),
];

const groups: ConformanceRow[][] = [
  row('isMemberOfGroup("00gFAKE1")', 136, {
    populated: [M, D(OKTA.isMemberOfGroup)],
    contrasting: [N, D(OKTA.isMemberOfGroup)],
    sparse: [N, D(OKTA.isMemberOfGroup)],
  }),
  row('!isMemberOfGroup("00gFAKE1")', 137, {
    populated: [N, D(OKTA.isMemberOfGroup)],
    contrasting: [M, D(OKTA.isMemberOfGroup)],
    sparse: [M, D(OKTA.isMemberOfGroup)],
  }),
  row('isMemberOfAnyGroup("00gFAKE1", "00gFAKE3")', 138, {
    populated: [M, D(OKTA.isMemberOfAnyGroup)],
    contrasting: [M, D(OKTA.isMemberOfAnyGroup)],
    sparse: [N, D(OKTA.isMemberOfAnyGroup)],
  }),
  row('isMemberOfGroupName("Sales Team")', 139, {
    populated: [M, D(OKTA.isMemberOfGroupName)],
    contrasting: [N, D(OKTA.isMemberOfGroupName)],
    sparse: [N, D(OKTA.isMemberOfGroupName)],
  }),
  row('isMemberOfGroupName("sales team")', 140, {
    populated: [N, S('case-sensitivity', 'medium', ...CASE)],
    contrasting: [N, A(...CASE)],
    sparse: [N, D(OKTA.isMemberOfGroupName)],
  }),
  row('isMemberOfGroupNameStartsWith("Sales")', 141, {
    populated: [M, D(OKTA.nameStartsWith)],
    contrasting: [N, D(OKTA.nameStartsWith)],
    sparse: [N, D(OKTA.nameStartsWith)],
  }),
  row('isMemberOfGroupNameContains("admin")', 142, {
    populated: [M, D(OKTA.nameContains)],
    contrasting: [N, D(OKTA.nameContains)],
    sparse: [N, D(OKTA.nameContains)],
  }),
  row('isMemberOfGroupNameRegex(".*admin.*")', 143, {
    populated: [M, A(...PATTERN)],
    contrasting: [N, A(...PATTERN)],
    sparse: [N, D(OKTA.nameRegex)],
  }),
  row('isMemberOfGroupNameRegex("admin")', 144, {
    populated: [N, S('regex-full-match', 'medium', ...PATTERN)],
    contrasting: [N, A(...PATTERN)],
    sparse: [N, D(OKTA.nameRegex)],
  }),
  // Okta's own example. Read with the slash as a delimiter it is ".*admin.*" and matches.
  row('isMemberOfGroupNameRegex("/.*admin.*")', 145, {
    populated: [N, S('regex-full-match', 'medium', 'full-match', 'slash-delimiter')],
    contrasting: [N, A('full-match', 'find', 'slash-delimiter')],
    sparse: [N, D(OKTA.nameRegex)],
  }),
  row('isMemberOfGroupNameRegex("a{1,3}dmin.*")', 146, {
    populated: [M, A(...PATTERN)],
    contrasting: [N, A(...PATTERN)],
    sparse: [N, A(...PATTERN)],
  }),
  row('isMemberOfGroupNameRegex("admin-.*")', undefined, {
    populated: [M, A(...PATTERN)],
    contrasting: [N, A(...PATTERN)],
  }),
  row('isMemberOfGroupNameRegex(".*")', undefined, {
    populated: [M, A(...PATTERN)],
    sparse: [N, D(OKTA.nameRegex)],
  }),
  row('isMemberOfAnyGroupName("Sales Team", "X")', 147, {
    populated: [M, NOT_LISTED_FN],
    contrasting: [N, NOT_LISTED_FN],
    sparse: [N, NOT_LISTED_FN],
  }),
  row('isMemberOfGroup("00gFAKE1") AND user.department == "Sales"', 148, {
    populated: [M, D(OKTA.helpCombinations)],
    contrasting: [N, D(OKTA.helpCombinations)],
    sparse: [N, D(OKTA.helpCombinations)],
  }),
  row('isMemberOfGroupName("Sales Team") AND isMemberOfGroup("00gFAKE3")', undefined, {
    populated: [N, D(OKTA.helpCombinations)],
    contrasting: [N, D(OKTA.helpCombinations)],
  }),
  row('isMemberOfGroup(user.countryCode) OR true', undefined, {
    populated: [M, D(OKTA.isMemberOfGroup)],
    sparse: [R('may-throw'), W('null-in-function')],
  }),
];

const account: ConformanceRow[][] = [
  row('user.getInternalProperty("status") == "ACTIVE"', 154, {
    populated: [M, D(OKTA.internalStatus)],
    contrasting: [N, D(OKTA.internalStatus)],
    sparse: [M, D(OKTA.internalStatus)],
    deprovisioned: [R('internal-property'), D(OKTA.deprovisionedUnsupported)],
  }),
  row("user.getInternalProperty('status') == 'SUSPENDED'", undefined, {
    populated: [N, D(OKTA.quoteStyles)],
    contrasting: [M, D(OKTA.quoteStyles)],
    deprovisioned: [R('internal-property'), D(OKTA.deprovisionedUnsupported)],
  }),
  row('"ACTIVE" != user.getInternalProperty("status")', undefined, {
    populated: [N, D(OKTA.internalStatus)],
    contrasting: [M, D(OKTA.internalStatus)],
    deprovisioned: [R('internal-property'), D(OKTA.deprovisionedUnsupported)],
  }),
  row('user.getInternalProperty("status") == "DEPROVISIONED"', undefined, {
    populated: [N, D(OKTA.internalStatus)],
    deprovisioned: [R('internal-property'), D(OKTA.deprovisionedUnsupported)],
  }),
  row('user.getInternalProperty("id") == "00uFAKEA"', 155, {
    populated: [M, D(OKTA.internalId)],
    contrasting: [N, D(OKTA.internalId)],
    sparse: [N, D(OKTA.internalId)],
    deprovisioned: [N, D(OKTA.internalId)],
  }),
  row('user.getInternalProperty("id") == "00uFAKEB"', undefined, {
    populated: [N, D(OKTA.internalId)],
    contrasting: [M, D(OKTA.internalId)],
  }),
  row('user.getInternalProperty("id") == "x" OR user.department == "Sales"', undefined, {
    populated: [M, D(OKTA.internalId)],
    contrasting: [N, D(OKTA.internalId)],
  }),
  row('user.getInternalProperty("created") == "x"', undefined, {
    populated: [R('internal-property'), W('internal-property')],
  }),
  row('user.getInternalProperty("created") == "x" OR user.department == "Sales"', undefined, {
    populated: [R('internal-property'), W('internal-property')],
  }),
  row('user.department == "Sales" OR user.getInternalProperty("foo") == "x"', undefined, {
    populated: [R('internal-property'), W('internal-property')],
  }),
  row('user.getInternalProperty() == "ACTIVE"', undefined, {
    populated: [R('fn-arity'), W('internal-property')],
  }),
  row('user.getInternalProperty("status", "x") == "ACTIVE"', undefined, {
    populated: [R('fn-arity'), W('internal-property')],
  }),
  row('user.getInternalProperty(user.department) == "ACTIVE"', undefined, {
    populated: [R('internal-property'), W('internal-property')],
  }),
];

/** Okta's own function examples, which read no attribute. */
const referenceExamples: ConformanceRow[][] = [
  row('Arrays.contains({10, 20, 30}, 10)', undefined, { populated: [M, D(OKTA.arraysContains)] }),
  row('Arrays.contains({10, 20, 30}, 50)', undefined, { populated: [N, D(OKTA.arraysContains)] }),
  row('Arrays.size({10, 20, 30}) == 3', undefined, { populated: [M, D(OKTA.arraysSize)] }),
  row('Arrays.isEmpty({10, 20})', undefined, { populated: [N, D(OKTA.arraysIsEmpty)] }),
  row('String.stringContains("This is a test", "test")', undefined, {
    populated: [M, D(OKTA.stringContains)],
  }),
  row('String.startsWith("Kiss", "K")', undefined, { populated: [M, D(OKTA.startsWith)] }),
  row('String.substringAfter("abc@example.com", "@") == "example.com"', undefined, {
    populated: [M, D(OKTA.substringAfter)],
  }),
  row('String.len("This") == 4', undefined, { populated: [M, D(OKTA.len)] }),
];

/** Every function, CSV, `matches`, group and account row. */
export const FUNCTION_ROWS: readonly ConformanceRow[] = [
  ...strings,
  ...missingInOr,
  ...arrays,
  ...csv,
  ...matches,
  ...nullArgument,
  ...outsideRules,
  ...groups,
  ...account,
  ...referenceExamples,
].flat();
