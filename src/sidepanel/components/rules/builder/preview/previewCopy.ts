/**
 * @module sidepanel/components/rules/builder/preview/previewCopy
 * @description Every word the rule builder's preview puts on screen, and every reason behind a
 * withheld mark, keyed by reason codes.
 *
 * @remarks
 * - Nothing branches on a string here: the gates read the codes, so any sentence can be
 *   rewritten without moving one.
 * - A count is stated flat, or its absence is named with the cause. No qualifier, no
 *   estimate, no question mark.
 * - `previewCopy.test.ts` holds every code to a non-empty sentence free of hedge words.
 *
 * @see docs/claims.md
 */
import type { RuleUnevaluableReason } from '../../../../../shared/ruleEvaluator';
import { unevaluableReasonText } from '../../../../../shared/rules/unevaluableReasonText';
import type { CandidateWithheldReason } from '../../../../../shared/rules/builder/preview/candidateSearch';
import type { MemberLossUndeterminedReason } from '../../../../../shared/rules/builder/preview/stepDown';
import { pluralize } from '../../../../../shared/utils/plural';
import {
  MAX_GROUPS_PER_NAME_SEARCH,
  MAX_PREVIEW_USERS,
} from '../../../../../shared/rules/builder/preview/previewInputs';
import type { ScopeOnlyReason } from '../../../../hooks/useRulePreview';
import type { RulePreviewReadProgress } from '../../../../hooks/useOktaApi/rulePreviewReads';
import type { CountWithheldReason, StepDownShown, TileWithheldReason } from './previewOutcome';
import { scopeProgressText } from './scopeCopy';
import { UNDETERMINED_WORD } from '../../../shared/verdictWords';

/** Why no preview ran or finished. A code; the sentence is below. */
export type PreviewFailure = 'schema-unavailable' | 'preview-failed' | 'scope-failed';

const USERS = { one: 'user', other: 'users' };

/** Why a step-down count is not stated: the reason behind a "Not stated" mark. */
export const COUNT_WITHHELD_TEXT: Record<CountWithheldReason, string> = {
  'population-incomplete': 'Not every user was checked, so a count would be a page.',
  'unevaluable-rows':
    'Some users could not be evaluated, so who falls below this line is not known.',
  'status-scope-unverified': 'Which user statuses Okta rules reach has not been verified.',
  'default-user-type-not-read': 'The org’s default user type was not read.',
  'member-user-type-not-read': 'A matching user’s type was not read.',
  'exclusions-not-read': 'The members of the rule’s excluded groups were not read.',
  'group-names-over-cap': `A group name in this condition matches more than ${MAX_GROUPS_PER_NAME_SEARCH} groups, so their members were not read.`,
};

/** Why a target group's joiners or leavers are not stated: the reason behind its mark. */
export const TILE_WITHHELD_TEXT: Record<TileWithheldReason, string> = {
  ...COUNT_WITHHELD_TEXT,
  'members-incomplete': 'This group’s members were not read in full.',
  'members-not-read':
    'This preview holds no member list for this group. Pick it as the scope to read one.',
  'rule-credit-not-read': 'A group-scoped preview does not read which rule added each member.',
  'removal-unverified':
    'What Okta does with existing members after a condition change has not been verified.',
  'removal-deferred-to-user-update':
    'Okta removes them at each person’s next profile update, not when the rule is saved.',
  'okta-keeps-members':
    'No one leaves: Okta keeps existing members when a rule’s condition changes.',
};

/**
 * How a target group's withheld joiners or leavers are marked. `okta-keeps-members` is no
 * absence: Okta removes no one, so the leavers cell states zero.
 */
export type TileMark =
  { readonly kind: 'zero' } | { readonly kind: 'withheld'; readonly word: string };

/** The mark for each tile reason. Typed, so no gate reads the sentence. */
export function tileMark(reason: TileWithheldReason): TileMark {
  switch (reason) {
    case 'okta-keeps-members':
      return { kind: 'zero' };
    case 'rule-credit-not-read':
    case 'removal-unverified':
    case 'removal-deferred-to-user-update':
      return { kind: 'withheld', word: WITHHELD_WORD.predicted };
    default:
      return { kind: 'withheld', word: WITHHELD_WORD.stated };
  }
}

/** The short words a withheld slot shows; the reason rides on the mark. */
export const WITHHELD_WORD = {
  stated: 'Not stated',
  predicted: 'Not predicted',
  notRun: 'Not run',
  idle: 'No condition',
  notConnected: 'Not connected',
  notRead: 'Not read',
  unreported: 'Not reported',
  noSnapshot: 'No full snapshot',
} as const;

/** Why one current member's departure could not be decided. */
export const LOSS_UNDETERMINED_TEXT: Record<MemberLossUndeterminedReason, string> = {
  'membership-attribution-unknown': 'Okta did not say which rule added them.',
  'other-source-unverified':
    'this rule added them and they no longer match. Okta removes people only this rule added; whether they are also in the group by hand or through another rule, and what Okta does then, has not been verified.',
  'rule-unevaluable-after': 'another active rule on the group could not be evaluated for them.',
};

/** Why a user search cannot bound the condition, so only a group scope previews it. */
export const CANDIDATE_WITHHELD_TEXT: Record<CandidateWithheldReason, string> = {
  negation: 'it negates a clause, and no user search returns a complement.',
  'transformed-attribute': 'it reads an attribute through a function, which a search cannot.',
  'substring-test': 'it tests for a suffix, which no user search operator matches.',
  'short-substring':
    'it tests for text under 3 characters long, and Okta search needs 3 or more to match on contained text.',
  'array-function': 'it uses an Arrays function, which no search operator matches.',
  'array-element-unverified':
    'it uses Arrays.contains, and whether Okta search matches one element of a list attribute has not been verified.',
  'presence-unverified':
    'it tests whether a text attribute is set, and whether Okta search counts an empty value as set has not been verified.',
  'presence-misses-empty':
    'it tests whether a text attribute is set, and Okta search leaves out users whose value is empty.',
  'presence-zero-false-unverified':
    'it tests whether a number or yes/no attribute is set, and whether Okta search counts 0 or false as set has not been verified for this kind of attribute.',
  'presence-misses-zero-false':
    'it tests whether a number or yes/no attribute is set, and Okta search leaves out users whose value is 0 or false.',
  'group-search-scope-unverified':
    'it names groups by name, and whether Okta group search returns app and built-in groups as well as Okta groups has not been verified.',
  'group-search-scope-partial':
    'it names groups by name, and Okta group search leaves out some kinds of group, so it cannot find every match.',
  'group-search-case-unverified':
    'it names groups by name, which isMemberOfGroupName matches across ASCII letter case, and whether Okta group search returns every case variant of a name has not been verified.',
  'group-search-case-exact':
    'it names groups by name, which isMemberOfGroupName matches across ASCII letter case, and Okta group search matches case exactly, so it cannot find every match.',
  'null-orders-lowest':
    'it tests for a value below a number, which a user without the attribute meets, and no search returns users without it.',
  'null-as-zero':
    'it tests for a value above a negative number or at least zero, which a user without the attribute meets if Okta reads the missing value as 0, and no search returns users without it.',
  'group-name-regex': 'it matches group names with a pattern, which no group search can find.',
  'group-argument': 'a group function is not called with literal group ids or names.',
  'unknown-attribute': 'it reads an attribute the org’s profile schema does not define.',
  'attribute-type': 'it compares an attribute of a type a search does not compare.',
  'literal-type': 'a value does not fit its attribute’s type or its operator.',
  'attribute-name': 'an attribute name cannot be written into a search safely.',
  'literal-unsearchable': 'a value holds a control character, which a search cannot carry.',
  'top-level-field':
    'it reads an account field such as user.status, which the preview does not evaluate.',
  'unknown-status':
    'it compares user.getInternalProperty("status") with a value that is not an Okta status.',
  'empty-prefix': 'it tests for an empty prefix, which Okta search has no settled answer for.',
  'unsupported-clause': 'it uses a clause shape no search translates.',
};

/** Why the preview did not produce an answer. */
export const FAILURE_TEXT: Record<PreviewFailure, string> = {
  'schema-unavailable': 'The org’s profile schema could not be read, so no preview was built.',
  'preview-failed': 'The preview stopped: a request to Okta failed.',
  'scope-failed': 'The group read stopped: a request to Okta failed.',
};

/** The preview has no result without a connection. The connection is the rung's one alert's to state. */
export const NOT_CONNECTED_TEXT =
  'No result is shown: the preview reads the org’s users from Okta.';

/** The condition does not parse, or the schema is still being read. */
export const IDLE_TEXT = 'Write a condition that parses to see who it would catch.';

/** A held group scope is being re-decided against an edit. */
export const STALE_TEXT = 'Re-checking the held members against the edited condition.';

/** The target-groups card's row labels and its read's button. */
export const ASSIGNED_APPS_TEXT = {
  label: 'Assigned apps',
  /** The row label for a group whose full list was not read: the snapshot's Group Push apps. */
  pushLabel: 'Group Push apps',
  rulesLabel: 'Other feeding rules',
  offer: 'Read all apps',
  retry: 'Retry apps',
} as const;

/** The condition's search matched more people than a preview reads. */
export const SEARCH_OVER_CAP_TEXT = `More than ${MAX_PREVIEW_USERS.toLocaleString()} people match this condition’s search, so there is no org-wide preview.`;

/** What to do about it, while no group is picked. */
export const SEARCH_OVER_CAP_NEXT = 'Pick a group above to preview within it.';

/** The needs-scope lead. */
export function needsScopeText(reason: ScopeOnlyReason): string {
  if (reason === 'search-over-cap') return SEARCH_OVER_CAP_TEXT;
  return `A user search cannot bound this condition: ${CANDIDATE_WITHHELD_TEXT[reason]}`;
}

/** The matches row's note on users the evaluator could not decide. */
export function notEvaluatedLine(n: number, reason: RuleUnevaluableReason): string {
  return `${pluralize(n, USERS)} not evaluated: ${unevaluableReasonText(reason)}`;
}

/** The matches row's split, when some users could not be decided. */
export function matchSummary(matched: number, notEvaluated: number): string {
  return `${matched.toLocaleString()} match · ${notEvaluated.toLocaleString()} not evaluated`;
}

/** Read progress, for the running state. */
export function progressText(
  progress:
    | { kind: 'reads'; progress: RulePreviewReadProgress }
    | { kind: 'scope'; groupName: string; read: number; memberCount: number | null },
): string {
  if (progress.kind === 'scope') {
    return scopeProgressText(progress.groupName, progress.read, progress.memberCount);
  }
  const { legsDone, legsTotal, rowsRead } = progress.progress;
  if (legsTotal === 0) return 'Starting the preview.';
  return `Reading: ${legsDone} of ${legsTotal} reads done, ${pluralize(rowsRead, 'row')} so far.`;
}

/** The leavers tile's note on members it could not decide. */
export function undecidedLossLine(reasons: readonly MemberLossUndeterminedReason[]): string {
  const tally = new Map<MemberLossUndeterminedReason, number>();
  for (const reason of reasons) tally.set(reason, (tally.get(reason) ?? 0) + 1);
  return [...tally]
    .map(
      ([reason, n]) =>
        `${pluralize(n, 'member')}: ${UNDETERMINED_WORD.toLowerCase()}: ${LOSS_UNDETERMINED_TEXT[reason]}`,
    )
    .join(' ');
}

/** Why an impact row is not stated. */
export const IMPACT_WITHHELD_TEXT = {
  'snapshot-unavailable': 'The org snapshot is not available here.',
  'apps-incomplete': 'The snapshot’s app-assignment walk has not finished.',
  'rules-incomplete': 'The snapshot’s rule walk has not finished.',
} as const;

/** A known-empty impact row. */
export const IMPACT_NONE = 'None';

/** Names the snapshot's age for a screen reader; the clock glyph names it on screen. */
export const SNAPSHOT_WORD = 'Snapshot';

/**
 * What the snapshot's age stands for, behind its mark. `age` is `getRelativeTime`'s word
 * ("3 days ago").
 */
export function snapshotReadText(age: string): string {
  return `The org snapshot behind these rows was taken ${age}.`;
}

/** Why the snapshot's age is not stated. */
export const SNAPSHOT_NEVER_TEXT = 'The org snapshot has not finished a full walk of this org.';

/** A target row's members whose departure could not be decided: "1 cannot be determined". */
export function undeterminedCountText(n: number): string {
  return `${n.toLocaleString()} ${UNDETERMINED_WORD.toLowerCase()}`;
}

/**
 * A target row's listed changes against their total: "3 of 45", or "3 listed" with no total.
 * `null` when the list is the whole of it, or empty.
 */
export function listedText(shown: number, total: number | null): string | null {
  if (shown === 0) return null;
  if (total === null) return `${shown.toLocaleString()} listed`;
  return shown < total ? `${shown.toLocaleString()} of ${total.toLocaleString()}` : null;
}

/** Why the header's read cannot be pressed, and why a scope pill cannot be chosen. */
export const UNAVAILABLE_TEXT = {
  pickGroup: 'Pick a group to preview within.',
  sizing: 'The group’s member count is still being read.',
  pickAnother: 'Pick another group.',
  running: 'Cancel the read to change the scope.',
  searchBounds: 'A user search bounds this condition, so it previews org-wide.',
  noGroupSearch: 'No group search is available here.',
  noOrgRead: 'No org-wide read is on offer for this condition.',
  noRead: 'No read is on offer for this answer.',
} as const;

/** The other-rules row's reason: the preview follows one hop. */
export const ONE_HOP_TEXT = 'Rules that fire because of these memberships are not followed.';

/** The answer slot's word while a read runs, for a screen reader. */
export const READING_WORD = 'Reading';

/** The progress bar's count: "1 / 3" reads, or "600 / 1,240" members. */
export function progressCount(done: number, total: number | null): string {
  return total === null
    ? done.toLocaleString()
    : `${done.toLocaleString()} / ${total.toLocaleString()}`;
}

/** The collapsed line: the subtraction when every term is known, else the matches alone. */
export function compactArithmetic(steps: StepDownShown): string {
  const { matches, notInStatusScope, excluded } = steps;
  if (matches.state !== 'known') return '';
  if (notInStatusScope.state === 'known' && excluded.state === 'known') {
    return `${matches.n.toLocaleString()} − ${notInStatusScope.n.toLocaleString()} − ${excluded.n.toLocaleString()}`;
  }
  return `${matches.n.toLocaleString()} match`;
}
