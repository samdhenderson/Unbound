/**
 * @module shared/rules/conformance/conformanceCitations
 * @description The Okta quotations and reading sets the conformance rows share, so each is
 * written once. See docs/rule-expression.md, "Conformance corpus".
 */
import { cite, type Reading } from './conformanceTypes';

/** Short quotations from Okta's reference pages, as fetched on 2026-12-17. */
export const OKTA = {
  spelBasis: cite('el', 'Okta Expression Language is based on SpEL'),
  quoteStyles: cite('el', 'wrap the parameter in quotation marks (`"$param"` or `\'$param\'`)'),
  internalId: cite('el', '`user.getInternalProperty("id")` | Returns the user\'s ID.'),
  internalStatus: cite('el', 'Use `user.getInternalProperty("status")` for group rules.'),
  deprovisionedUnsupported: cite('el', "`DEPROVISIONED` isn't supported for this function."),
  stringConstant: cite('el', "Refer to a `String` constant | `'Hello world'`"),
  booleanConstant: cite('el', 'Refer to a `Boolean` constant | `true`'),
  arrayElement: cite(
    'el',
    'Refer to an `Array` element | `{1, 2, 3}[0]` or `user.arrayProperty[0]`',
  ),
  concat: cite('el', 'Concatenate two strings | `user.firstName + user.lastName`'),
  concatSpace: cite('el', 'Concatenate two strings with space'),
  ternary: cite('el', "`user.groupCode == 123 ? 'Sales' : 'Other'`"),
  elvis: cite(
    'el',
    'provides a default value if an expression evaluates to null or an empty string',
  ),
  equalityNote: cite(
    'el',
    'Use the double equals sign `==` to check for equality and `!=` for inequality.',
  ),
  relational: cite('el', 'Standard relational operators including `<`, `>`, `<=`, and `>=`.'),
  notOperator: cite('el', 'The `!` operator to designate NOT'),
  salaryGte: cite('el', '`user.salary >= 1000000`'),
  notContractor: cite('el', '`!user.isContractor`'),
  salaryCompound: cite('el', '`user.salary > 1000000 AND !user.isContractor`'),
  nullBlankSample: cite(
    'el',
    'To catch user attributes that are null or blank, use the following valid conditional expression',
  ),
  nullCheck: cite('el', 'If a profile attribute has never been populated, catch it with'),
  blankCheck: cite('el', "it's no longer `null` but an empty string"),
  rulesAllow: cite(
    'el',
    'Group rule conditions only allow `String`, `Arrays`, and `user` expressions.',
  ),
  hasBadge: cite(
    'el',
    'the following expressions are allowed in group rule conditions: `user.hasBadge`',
  ),
  emailContains: cite('el', '`String.stringContains(user.email, "@example.com")`'),
  arraysContainsAllowed: cite('el', '`Arrays.contains(user.favoriteColors, "blue")`'),
  convertRefused: cite(
    'el',
    "When using group rule expressions, the following expression isn't allowed",
  ),
  timeRefused: cite('el', "Time functions aren't supported directly in group rule conditions."),
  groupsClaimsOnly: cite(
    'el',
    'The following functions are designed to work only with group claims.',
  ),
  csv: cite(
    'el',
    'You can use comma-separated values (CSV) as an input parameter for all `Arrays*` functions.',
  ),
  arraysSizeNull: cite('el', '`Arrays.size(NULL)` | 0'),
  arraysIsEmptyNull: cite('el', '`Arrays.isEmpty(NULL)` | true'),
  arraysContains: cite('el', '`Arrays.contains({10, 20, 30}, 10)` | true'),
  arraysSize: cite('el', '`Arrays.size({10, 20, 30})` | 3'),
  arraysIsEmpty: cite('el', '`Arrays.isEmpty({10, 20})` | false'),
  arraysGet: cite('el', '`Arrays.get({0, 1, 2}, 0)` | 0'),
  arraysAdd: cite('el', '`Arrays.add(user.arrayAttribute, 40)` | `{10, 20, 30, 40}`'),
  arraysFlatten: cite('el', '`Arrays.flatten(10, {20, 30}, 40)` | `{10, 20, 30, 40}`'),
  toCsvString: cite('el', '`Arrays.toCsvString({"This", "is", " a ", "test"})` | This,is, a ,test'),
  append: cite('el', '`String.append("This is", " a test")` | This is a test'),
  join: cite('el', '`String.join(",", "This", "is", "a", "test")` | This,is,a,test'),
  len: cite('el', '`String.len("This")` | 4'),
  removeSpaces: cite('el', '`String.removeSpaces("This is a test")` | Thisisatest'),
  replace: cite('el', '`String.replace("This is a test", "is", "at")` | That at a test'),
  startsWith: cite('el', '`String.startsWith("Kiss", "K")` | true'),
  stringContains: cite('el', '`String.stringContains` | (String input, String searchString)'),
  stringSwitch: cite(
    'el',
    '`String.stringSwitch("Substrings count", "default", "ring", "value1")` | value1',
  ),
  substring: cite('el', '`String.substring("This is a test", 2, 9)` | is is a'),
  substringAfter: cite('el', '`String.substringAfter("abc@okta.com", "@")` | okta.com'),
  substringBefore: cite('el', '`String.substringBefore("abc@okta.com", "@")` | abc'),
  toUpperCase: cite('el', '`String.toUpperCase("This")` | THIS'),
  toLowerCase: cite('el', '`String.toLowerCase("ThiS")` | this'),
  deprecatedToLowerCase: cite('el', '`toLowerCase(source.firstName)` | AlexANDER | alexander'),
  deprecatedSubstringBefore: cite(
    'el',
    "`substringBefore(user.email, '@')` | alex@okta.com | alex",
  ),
  backslash: cite('el', '`"XDOMAIN\\" + toLowerCase(substring( user.firstName, 0, 1))`'),
  isMemberOfGroup: cite('el', '`isMemberOfGroup` | Boolean | Group ID'),
  isMemberOfAnyGroup: cite('el', '`isMemberOfAnyGroup` | Boolean | List of group IDs'),
  isMemberOfGroupName: cite('el', '`isMemberOfGroupName("group1")`'),
  nameStartsWith: cite('el', '`isMemberOfGroupNameStartsWith("San Fr")`'),
  nameContains: cite('el', '`isMemberOfGroupNameContains("admin")`'),
  nameRegex: cite('el', '`isMemberOfGroupNameRegex` | Boolean | Regular expression'),
  helpEquality: cite('help-create-group-rules', 'Equality checks: `==`'),
  helpBoolean: cite('help-create-group-rules', 'Boolean operators: `AND`, `OR`, `!` (`NOT`)'),
  helpCity: cite('help-create-group-rules', '`user.city == "San Francisco"`'),
  helpSalary: cite('help-create-group-rules', '`user.salary > 1000000`'),
  helpNotSpaced: cite('help-create-group-rules', '`! user.isContractor`'),
  helpStringContains: cite(
    'help-create-group-rules',
    '`String.stringContains(user.department, "Sales")`',
  ),
  helpBooleanResult: cite('help-create-group-rules', 'Expressions must evaluate to Boolean.'),
  helpSyntax: cite('help-create-group-rules', 'Expressions must have a valid syntax'),
  helpAssignment: cite(
    'help-create-group-rules',
    "Expressions can't contain an assignment `=` operator.",
  ),
  helpAppAttributes: cite('help-create-group-rules', "Application attributes aren't supported."),
  helpUserAndGroup: cite(
    'help-create-group-rules',
    'Only group and user attributes are supported.',
  ),
  helpCombinations: cite('help-create-group-rules', 'Combinations of attributes and groups'),
  oieStatus: cite(
    'el-oie',
    "You can't use the `user.status` expression directly with group rules.",
  ),
} as const;

const LIVE_RECORD = 'docs/adr/0039-group-rules-observed-in-a-live-org.md';
/** A shape the live check of 2026-12-19 ran. */
export const LIVE_OBSERVED = `${LIVE_RECORD} §1`;
/** A shape that check generalises to along the same mechanism, as the record lists. */
export const LIVE_GENERALISED = `${LIVE_RECORD} §5`;

/** The live observation of `!` over a missing value, standing alone. */
export const NEGATED_NULL_OBSERVED = 'docs/adr/0004-absent-attribute-is-null.md §4';

/** A missing value given to a String predicate. */
export const MISSING_TO_PREDICATE: readonly Reading[] = ['false', 'null', 'empty-text', 'stop'];
/** A missing value given to a value-returning String function. */
export const MISSING_TO_VALUE: readonly Reading[] = ['null', 'empty-text', 'stop'];
/** A missing value on one side of `>` or `>=`. */
export const MISSING_ORDERED: readonly Reading[] = ['null-orders-lowest', 'stop'];
/** A missing value as a truth value. */
export const MISSING_TRUTH: readonly Reading[] = ['false', 'stop'];
export const PATTERN: readonly Reading[] = ['full-match', 'find'];
/** Syntax SpEL has and Okta's reference does not show. */
export const SPEL_ONLY: readonly Reading[] = ['spel-grammar', 'refused-at-save'];
/** A function, attribute or syntax Okta's reference does not list. */
export const UNLISTED: readonly Reading[] = ['accepted', 'refused-at-save'];
