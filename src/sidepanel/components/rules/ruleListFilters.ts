/**
 * @module sidepanel/components/rules/ruleListFilters
 * @description The Rules list's two filter axes, `Status` and the `Conflicts` toggle, and the
 * pure helpers that apply them, count their pills and restore them from a saved tab state.
 *
 * @remarks
 * - The two axes combine, as Groups' and Apps' do: a reader can ask for the active rules that
 *   conflict. Only active rules are checked for conflicts (`detectConflicts`), so under
 *   Inactive or Broken the Conflicts count is always zero, and says why.
 * - The status words come from {@link shared/ruleUtils.ruleStatusBadge}, so the pill, the
 *   row badge and the header fact say the same word.
 *
 * @see docs/component-primitives.md
 */
import type { FormattedRule, GroupRuleStatus } from '../../../shared/types';
import { ruleStatusBadge } from '../../../shared/ruleUtils';

/** The `Status` axis: every rule, or one Okta status. */
export type RuleStatusFilter = 'all' | 'active' | 'inactive' | 'broken';

/** The `Show` axis: every rule, or the conflicting ones. */
export type RuleShowFilter = 'all' | 'conflicts';

/** The Okta status each non-`all` status bucket keeps. */
const STATUS_OF: Record<Exclude<RuleStatusFilter, 'all'>, GroupRuleStatus> = {
  active: 'ACTIVE',
  inactive: 'INACTIVE',
  broken: 'INVALID',
};

/**
 * The status pills, in display order. Each label is the row badge's word for
 * that status, so a filter never names a state the rows do not.
 */
export const RULE_STATUS_OPTIONS: ReadonlyArray<{ value: RuleStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: ruleStatusBadge('ACTIVE').text },
  { value: 'inactive', label: ruleStatusBadge('INACTIVE').text },
  { value: 'broken', label: ruleStatusBadge('INVALID').text },
];

/**
 * Whether a rule falls in a status bucket.
 *
 * @param rule - The rule to test.
 * @param filter - The chosen status bucket.
 * @returns `true` when the rule's status is the bucket's, or the bucket is `all`.
 */
export function ruleMatchesStatus(rule: Pick<FormattedRule, 'status'>, filter: RuleStatusFilter) {
  return filter === 'all' || rule.status === STATUS_OF[filter];
}

/**
 * Whether a rule falls in a `Show` bucket.
 *
 * @param rule - The rule to test.
 * @param filter - The chosen `Show` bucket.
 * @returns `true` under `all`, or when the rule has at least one conflict.
 */
export function ruleMatchesShow(rule: Pick<FormattedRule, 'conflicts'>, filter: RuleShowFilter) {
  return filter === 'all' || (rule.conflicts?.length ?? 0) > 0;
}

/** The number on each pill. `null` is a count that cannot be stated. */
export interface RuleFilterCounts {
  /** One count per `Status` pill. */
  status: Record<RuleStatusFilter, number>;
  /** Rules with a conflict, or `null` when a rule carries no conflict check. */
  conflicts: number | null;
}

/**
 * Why the Conflicts pill cannot be pressed under a status choice, or `undefined`
 * when it can. `detectConflicts` checks active rules only, so an inactive or
 * broken rule never carries a conflict.
 *
 * @param statusFilter - The current `Status` choice.
 * @returns The reason, as one plain sentence, or `undefined`.
 */
export function conflictsUncheckedReason(statusFilter: RuleStatusFilter): string | undefined {
  return statusFilter === 'inactive' || statusFilter === 'broken'
    ? 'Only active rules are checked for conflicts.'
    : undefined;
}

const STATUS_FILTERS: RuleStatusFilter[] = ['all', 'active', 'inactive', 'broken'];

/**
 * Count each pill as the rows pressing it would show. The axes combine, so each
 * axis is counted within the other's current choice.
 *
 * @param rules - The rules the pills narrow (already searched).
 * @param statusFilter - The current `Status` choice.
 * @param showFilter - The current `Show` choice.
 * @returns Every pill's count. Conflicts is `null` when a rule carries no
 *   conflict check, because absent is not zero.
 */
export function ruleFilterCounts(
  rules: readonly FormattedRule[],
  statusFilter: RuleStatusFilter,
  showFilter: RuleShowFilter,
): RuleFilterCounts {
  const inShow = rules.filter((r) => ruleMatchesShow(r, showFilter));
  const inStatus = rules.filter((r) => ruleMatchesStatus(r, statusFilter));
  const status = Object.fromEntries(
    STATUS_FILTERS.map((f) => [f, inShow.filter((r) => ruleMatchesStatus(r, f)).length]),
  ) as Record<RuleStatusFilter, number>;
  const checked = inStatus.every((r) => Array.isArray(r.conflicts));
  return {
    status,
    conflicts: checked ? inStatus.filter((r) => ruleMatchesShow(r, 'conflicts')).length : null,
  };
}

/** The two axes as a saved tab state may hold them. */
export interface SavedRuleFilters {
  /** The `Status` axis, as saved since the two-axis panel. */
  statusFilter?: string;
  /** The `Show` axis, as saved since the two-axis panel. */
  showFilter?: string;
  /** The single-chip filter a state saved before the two-axis panel holds. */
  activeFilter?: string;
}

const STATUS_VALUES = new Set<string>(['all', 'active', 'inactive', 'broken']);
const SHOW_VALUES = new Set<string>(['all', 'conflicts']);

/**
 * Read the two axes back out of a saved Rules tab state.
 *
 * A value this version does not offer restores as `all`, including the retired
 * `current-group`. A state saved by the
 * one-chip panel maps its chip onto the axis it belonged to, except its old
 * "not in force" chip: that one covered two statuses the new axis keeps apart,
 * so picking either would narrow the list to something the reader never chose.
 *
 * @param saved - The persisted fields, any of which may be missing.
 * @returns Both axes, each a value the panel offers.
 */
export function restoreRuleFilters(saved: SavedRuleFilters): {
  statusFilter: RuleStatusFilter;
  showFilter: RuleShowFilter;
} {
  const statusFilter = (
    saved.statusFilter && STATUS_VALUES.has(saved.statusFilter) ? saved.statusFilter : 'all'
  ) as RuleStatusFilter;
  const showFilter = (
    saved.showFilter && SHOW_VALUES.has(saved.showFilter) ? saved.showFilter : 'all'
  ) as RuleShowFilter;
  if (saved.statusFilter !== undefined || saved.showFilter !== undefined) {
    return { statusFilter, showFilter };
  }
  switch (saved.activeFilter) {
    case 'active':
      return { statusFilter: 'active', showFilter: 'all' };
    case 'conflicts':
      return { statusFilter: 'all', showFilter: 'conflicts' };
    default:
      return { statusFilter: 'all', showFilter: 'all' };
  }
}
