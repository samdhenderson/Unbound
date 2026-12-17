/**
 * @module sidepanel/components/qualification/qualificationText
 * @description Every mark and sentence a qualification check puts on screen, keyed by the typed
 * verdicts in `shared/membership/qualificationTypes`.
 *
 * @remarks
 * - The engine carries no copy. A surface never branches on a string written here
 *   (`docs/claims.md`).
 * - Voice: state the fact, or name the absence and its reason. No hedges.
 *
 * @see docs/claims.md
 */

import type { BadgeVariant } from '../shared';
import { userStatusWord } from '../shared/status';
import type {
  GroupUserVerdict,
  RuleUserHeadline,
  RuleUserVerdict,
} from '../../../shared/membership/qualificationTypes';
import type { ExclusionRoute } from '../../../shared/utils/membershipAnalysis';
import type { GroupRuleStatus, UserStatus } from '../../../shared/types';
import { ruleStatusBadge } from '../../../shared/ruleUtils';
import { UNDETERMINED_WORD } from '../shared/verdictWords';

/** A badge: a word or two, its treatment, and what a short word cannot carry. */
export interface HeadlinePresentation {
  /** A word or two, for the badge. */
  readonly label: string;
  readonly variant: BadgeVariant;
  /** The badge's `title`: what the status means. */
  readonly title?: string;
  /**
   * Why a fact is absent, for a badge that names an absence. Rendered as the `title` and as
   * screen-reader text, so the reason travels with the short word.
   */
  readonly reason?: string;
}

/**
 * The headline of a compact card, per {@link RuleUserHeadline}. An inactive rule whose
 * condition matches leads with what the condition says; the rule's status rides beside it.
 */
const HEADLINES: Record<RuleUserHeadline, HeadlinePresentation> = {
  grants: { label: 'Qualifies', variant: 'success' },
  'inactive-would-match': { label: 'Matches', variant: 'neutral' },
  'does-not-match': { label: 'Does not match', variant: 'danger' },
  excluded: { label: 'Excluded', variant: 'danger' },
  undetermined: { label: UNDETERMINED_WORD, variant: 'neutral' },
};

/**
 * Whether a rule reaches a user of their status: `in`, `out` (verified), or `unverified`
 * while the fact is pending and the status is not the one both readings include.
 */
export type StatusScope = 'in' | 'out' | 'unverified';

/**
 * A fact that qualifies the condition's verdict, which the clause ledger's chip cannot carry.
 * Read from the typed verdict, never from copy.
 */
export type CheckQualifier =
  /** The rule is not ACTIVE, so whatever the condition says places nobody today. */
  | { readonly kind: 'rule-status'; readonly status: GroupRuleStatus }
  /** The rule excludes the user, by name or by a group they are in. */
  | { readonly kind: 'excluded'; readonly route: Exclude<ExclusionRoute, 'none'> }
  /** The rule carries no condition, so there is no ledger to read. */
  | { readonly kind: 'no-condition' }
  /**
   * A draft whose condition matches a user whose status Okta rules skip (`out`), or whose
   * status the verified scope has not been read for (`unverified`).
   */
  | {
      readonly kind: 'status-scope';
      readonly scope: Exclude<StatusScope, 'in'>;
      readonly userStatus: UserStatus;
    };

/** What the check reports beside the condition, for {@link checkQualifiers}. */
export interface QualifierContext {
  /**
   * Set for a draft in the builder: the rule's status is not part of what a draft
   * check says, and the user's status scope is.
   */
  readonly draft?: { readonly statusScope: StatusScope; readonly userStatus: UserStatus };
}

/**
 * The qualifiers a check states beside the condition's verdict, in reading order. Together
 * with the ledger's chip they tell every {@link RuleUserHeadline} apart.
 */
export function checkQualifiers(
  verdict: RuleUserVerdict,
  context: QualifierContext = {},
): CheckQualifier[] {
  const marks: CheckQualifier[] = [];
  if (verdict.exclusion !== 'none') marks.push({ kind: 'excluded', route: verdict.exclusion });
  if (verdict.undeterminedReason === 'no-condition') marks.push({ kind: 'no-condition' });
  const { draft } = context;
  if (!draft) {
    if (!verdict.active) marks.push({ kind: 'rule-status', status: verdict.status });
  } else if (
    draft.statusScope !== 'in' &&
    verdict.exclusion === 'none' &&
    verdict.condition.outcome === 'match'
  ) {
    marks.push({ kind: 'status-scope', scope: draft.statusScope, userStatus: draft.userStatus });
  }
  return marks;
}

/**
 * A compact card's badges, in reading order: the headline, then each qualifier it does not
 * already state. An exclusion's own badge names the route, so it stands in for "Excluded".
 * Every {@link RuleUserHeadline} reads from these words alone, never by elimination.
 */
export function compactPresentation(verdict: RuleUserVerdict): HeadlinePresentation[] {
  const qualifiers = checkQualifiers(verdict).map(qualifierPresentation);
  return verdict.headline === 'excluded'
    ? qualifiers
    : [HEADLINES[verdict.headline], ...qualifiers];
}

/** The badge for a {@link CheckQualifier}. */
export function qualifierPresentation(mark: CheckQualifier): HeadlinePresentation {
  switch (mark.kind) {
    case 'rule-status': {
      const badge = ruleStatusBadge(mark.status);
      return { label: badge.text, variant: badge.variant, title: badge.title };
    }
    case 'excluded':
      return {
        label: mark.route === 'user' ? 'On exclusion list' : 'In excluded group',
        variant: 'danger',
      };
    case 'no-condition':
      return { label: 'No condition', variant: 'neutral' };
    case 'status-scope':
      return mark.scope === 'out'
        ? { label: `Rules skip ${userStatusWord(mark.userStatus)}`, variant: 'warning' }
        : {
            label: `Unverified: rules reach ${userStatusWord(mark.userStatus)}`,
            variant: 'neutral',
            reason: 'Which user statuses Okta rules reach has not been verified.',
          };
  }
}

/**
 * The one fact a group verdict's badge cannot carry, or `null`. Okta applies rules
 * asynchronously, so a user a rule qualifies is not a member until Okta runs it; without that
 * line "Qualifies" beside a non-member reads as a contradiction an admin would act on.
 */
export function groupVerdictNote(kind: GroupUserVerdict['kind']): string | null {
  return kind === 'would-be-added' ? 'Okta applies rules asynchronously.' : null;
}

/** The badge for a group × user verdict, keyed by its `kind`. */
export function groupVerdictPresentation(kind: GroupUserVerdict['kind']): HeadlinePresentation {
  switch (kind) {
    case 'already-member':
      return { label: 'Member', variant: 'success' };
    case 'would-be-added':
      return { label: 'Qualifies', variant: 'success' };
    case 'not-qualified':
      return { label: 'Not qualified', variant: 'danger' };
    case 'app-managed':
      return { label: 'App-managed', variant: 'neutral' };
    case 'no-feeding-rule':
      return { label: 'No feeding rule', variant: 'neutral' };
    case 'inventory-unavailable':
      return {
        label: 'Rules not loaded',
        variant: 'neutral',
        reason: 'The rules that feed this group did not load, so none was checked.',
      };
    case 'undetermined':
      return { label: UNDETERMINED_WORD, variant: 'neutral' };
  }
}

/** The rules a group verdict carries as evidence; `[]` for the kinds that carry none. */
export function rulesOf(verdict: GroupUserVerdict): readonly RuleUserVerdict[] {
  return 'rules' in verdict ? verdict.rules : [];
}

const HEADLINE_ORDER: Record<RuleUserHeadline, number> = {
  grants: 0,
  undetermined: 1,
  'does-not-match': 2,
  excluded: 3,
  'inactive-would-match': 4,
};

/** Rules in the order a reader wants them: what grants first, what is moot last. */
export function orderByHeadline(rules: readonly RuleUserVerdict[]): RuleUserVerdict[] {
  return [...rules].sort((a, b) => HEADLINE_ORDER[a.headline] - HEADLINE_ORDER[b.headline]);
}
