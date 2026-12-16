/**
 * @module sidepanel/components/rules/builder/expression/expressionCopy
 * @description Every word the expression editor shows, keyed by the codes the tree, the
 * catalog and the edits carry.
 *
 * @remarks
 * - Covers function and parameter labels, group names, the unset-attribute marks, and the
 *   sentence for each refused edit. Why an island is kept as written is
 *   `sentence/sentenceLabels.KEPT_REASON_TEXT`.
 * - A decision never reads this copy; it reads the codes.
 * - Each sentence asserts or withholds: a refusal says the edit was not applied and why. None
 *   guesses what the admin meant.
 * - Nothing here is specific to group rules. A surface decides what is offered, and this
 *   module only names it.
 *
 * @see docs/claims.md
 */
import type { CatalogName, ParamLabel } from '../../../../../shared/rules/dialect/catalog';
import type { TreeEditRefusal } from '../../../../../shared/rules/builder/tree/editKit';
import type { TreePrintRefusal } from '../../../../../shared/rules/builder/tree/print';
import type { GroupKind } from '../../../../../shared/rules/builder/tree/types';

/**
 * Every code an expression edit can be refused with: the edit engine's own, and the
 * printer's (an `unprintable` edit carries one).
 */
export type ExpressionRefusalCode = Exclude<TreeEditRefusal, 'unprintable'> | TreePrintRefusal;

/** Refusal code → the sentence shown under the block the edit was refused on. */
export const EXPRESSION_REFUSAL_TEXT: Record<ExpressionRefusalCode, string> = {
  unparseable: 'Not applied: the expression does not parse, so it has no blocks to edit.',
  'no-such-node': 'Not applied: the expression changed before this edit landed. Make it again.',
  'not-a-group': 'Not applied: this edit needs an All or Any group, and this is not one.',
  'not-a-call': 'Not applied: this edit needs a function call, and this is not one.',
  'not-a-concat': 'Not applied: this edit needs joined text, and this is not it.',
  'index-out-of-range': 'Not applied: that position is outside this block.',
  'nothing-to-join':
    'Not applied: All and Any join two or more conditions, and this group has one.',
  'not-negatable': 'Not applied: the whole expression has no single block to negate.',
  'not-siblings': 'Not applied: only blocks side by side in one group can be grouped.',
  'too-few-to-wrap': 'Not applied: a group needs at least two blocks, and there is no next block.',
  'no-parent-group': 'Not applied: this block has no enclosing group to move into.',
  'not-a-sibling-group': 'Not applied: the block beside this one is not a group.',
  'not-removable':
    'Not applied: this slot cannot be empty. Replace its value instead of deleting it.',
  'cannot-move': 'Not applied: there is no block on that side to swap with.',
  'unknown-function': 'Not applied: the editor does not know that function.',
  'unpinned-function':
    'Not applied: that function’s arguments are not known, so it is not offered.',
  'refused-on-surface': 'Not applied: this kind of expression does not allow that function.',
  'no-group-ids': 'Not applied: a membership check needs at least one group.',
  'not-case-foldable':
    'Not applied: ignore case applies to text compared with or tested against a text value, and this is not one.',
  'not-joinable':
    'Not applied: this is a value inside a block, and only a condition can be joined with and or or.',
  'into-itself': 'Not applied: a group cannot be moved inside itself.',
  'would-not-parse': 'Not applied: the edit would leave text that does not parse.',
  'non-finite': 'Not applied: the value must be a finite number.',
  'negative-zero': 'Not applied: -0 reads back as 0. Use 0.',
  'group-too-small': 'Not applied: a group needs at least two blocks.',
  'concat-too-small': 'Not applied: joined text needs at least two parts.',
  'bad-callee': 'Not applied: that function name has no spelling an expression can use.',
  'source-not-offered': 'Not applied: this kind of expression cannot read from that source.',
  'unknown-internal-property':
    'Not applied: this kind of expression does not declare that property.',
  'text-unparseable': 'Not applied: the text kept as written does not parse.',
  'no-dialect-spelling': 'Not applied: this kind of expression has no way to write that.',
  'no-round-trip': 'Not applied: the result would not read back exactly as written.',
};

/** Catalog entry → its plain-English name, shown over the Okta name. */
export const FUNCTION_LABEL: Record<CatalogName, string> = {
  'String.toLowerCase': 'Lower case',
  'String.toUpperCase': 'Upper case',
  'String.removeSpaces': 'Remove spaces',
  'String.substringAfter': 'Part after',
  'String.substringBefore': 'Part before',
  'String.len': 'Length',
  'String.stringContains': 'Contains',
  'String.startsWith': 'Starts with',
  'String.endsWith': 'Ends with',
  'Arrays.contains': 'List contains',
  'Arrays.isEmpty': 'List is empty',
  isMemberOfGroup: 'Member of group',
  isMemberOfAnyGroup: 'Member of any group',
  isMemberOfGroupName: 'Member of the group named',
  isMemberOfAnyGroupName: 'Member of any group named',
  isMemberOfGroupNameStartsWith: 'Member of a group whose name starts with',
  isMemberOfGroupNameContains: 'Member of a group whose name contains',
  isMemberOfGroupNameRegex: 'Member of a group whose name matches',
  'String.stringSwitch': 'Switch on text',
  'String.substring': 'Substring',
  'String.replace': 'Replace',
  'String.append': 'Append',
  'String.join': 'Join with a separator',
  'Arrays.size': 'List size',
  'Arrays.toCsvString': 'List as text',
  'Arrays.get': 'List item',
  'Time.*': 'Time functions',
  'Convert.*': 'Conversion functions',
  Instant: 'Instant',
  DateTime: 'DateTime',
  'String.replaceFirst': 'Replace first',
  'Arrays.add': 'Add to list',
  'Arrays.remove': 'Remove from list',
  'Arrays.clear': 'Empty list',
  'Groups.*': 'Group-claim functions',
  'Arrays.flatten': 'Flatten list',
  'Version.greaterThan': 'Version is later than',
  'Version.lessThan': 'Version is earlier than',
  'Within.days': 'Is within days of now',
  'Within.hours': 'Is within hours of now',
  'Within.minutes': 'Is within minutes of now',
  'Within.seconds': 'Is within seconds of now',
  isMemberOfCriteria: 'Member of a group matching criteria',
  getGroupsCriteria: 'Groups matching criteria',
};

/** Parameter label code → the label over its argument slot. */
export const PARAM_LABEL: Record<ParamLabel, string> = {
  text: 'Text',
  search: 'Search for',
  prefix: 'Prefix',
  suffix: 'Suffix',
  separator: 'Separator',
  target: 'Find',
  replacement: 'Replace with',
  start: 'Start',
  end: 'End',
  input: 'Input',
  default: 'Otherwise',
  key: 'When',
  value: 'Then',
  list: 'List',
  item: 'Item',
  position: 'Position, counting from 0',
  groupId: 'Group',
  groupName: 'Group name',
  namePrefix: 'Name starts with',
  nameFragment: 'Name contains',
  version: 'Version',
  time: 'Date and time',
  amount: 'How many',
  namePattern: 'Name pattern',
};

/** Connective → how a group names itself to a screen reader. */
export const GROUP_NAME: Record<GroupKind, string> = {
  all: 'All of these conditions',
  any: 'Any of these conditions',
};

/**
 * What a comparison with a boolean says about a user with no value for the
 * attribute: an absent attribute is `null`, and `==`/`!=` are
 * null-safe. `!` over `null` throws in SpEL and Okta reports nothing, so the
 * user is not matched.
 */
export type UnsetNoteCode = 'matches-unset' | 'misses-unset' | 'errors-unset';

/** Unset-attribute note → the line under the block. */
export const UNSET_NOTE: Record<UnsetNoteCode, string> = {
  'matches-unset': 'Also matches users where this is not set.',
  'misses-unset': 'Does not match users where this is not set.',
  'errors-unset':
    'Okta can’t evaluate this for users where this is not set, so it does not match them.',
};

/** The short mark on a row whose comparison treats an unset attribute specially; the note is its reason. */
export const UNSET_MARK: Record<UnsetNoteCode, string> = {
  'matches-unset': 'Matches unset',
  'misses-unset': 'Skips unset',
  'errors-unset': 'Skips unset',
};

/** Block kind → the word its accessible name starts with. */
export const BLOCK_KIND_NAME = {
  group: 'Group',
  compare: 'Condition',
  membership: 'Group membership',
  test: 'Test',
  value: 'Value',
  island: 'Kept as written',
  conditional: 'If, then, otherwise',
  index: 'List item',
  elvis: 'Use, otherwise use',
  concat: 'Join text',
  not: 'NOT',
} as const;

/**
 * The text a block's accessible name quotes, cut to a readable length. Counted in
 * code points so no character is split.
 */
export const BLOCK_NAME_MAX_CHARS = 120;
