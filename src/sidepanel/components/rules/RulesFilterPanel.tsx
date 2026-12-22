/**
 * @module sidepanel/components/rules/RulesFilterPanel
 * @description The Rules rung's filter card: the `Status` pills and the `Conflicts` toggle,
 * which combine, with a quiet Clear while either is on.
 *
 * @remarks
 * - It renders inside the strip's band, under `RulesSearchRow`, so it opens where its
 *   `FilterToggle` is at any scroll offset. Escape inside it closes it.
 * - Each pill carries the rows pressing it would show. With no counts the pills carry no
 *   number, never a `0`.
 * - One rule for a zero: a pill at a stated zero and not pressed stands down; a pressed pill
 *   never does; an unknown count is never a zero. Conflicts under Inactive or Broken states
 *   its reason, because only active rules are checked.
 * - The sort is not here: it orders the list without narrowing it, so it sits on the count
 *   row (`RulesListPanel`) and never counts as a filter.
 *
 * @see docs/component-primitives.md
 */
import React, { useId } from 'react';
import { Button, FilterPill } from '../shared';
import {
  RULE_STATUS_OPTIONS,
  conflictsUncheckedReason,
  type RuleFilterCounts,
  type RuleShowFilter,
  type RuleStatusFilter,
} from './ruleListFilters';

/** The two axes {@link countActiveRuleFilters} reads. */
export interface RuleFilterAxes {
  /** The `Status` axis. */
  statusFilter: RuleStatusFilter;
  /** The `Conflicts` toggle, persisted as the `Show` axis. */
  showFilter: RuleShowFilter;
}

/**
 * How many axes the reader has moved off their default: the number on the strip's
 * {@link sidepanel/components/shared/FilterToggle} badge, and the only statement of this card's
 * state once it is closed. One per axis, never one per pill. The sort is not a filter.
 *
 * @param axes - The card's two axes.
 * @returns The badge count, 0 to 2.
 */
export const countActiveRuleFilters = ({ statusFilter, showFilter }: RuleFilterAxes): number =>
  (statusFilter !== 'all' ? 1 : 0) + (showFilter !== 'all' ? 1 : 0);

/** A pill label with its count, or the bare label when the count is not known. */
const counted = (label: string, count: number | null | undefined) =>
  count == null ? label : `${label} (${count})`;

/** Props for {@link RulesFilterPanel}. */
export interface RulesFilterPanelProps {
  /** DOM id of the card: the toggle's `aria-controls`. */
  id: string;
  /** The `Status` axis. */
  statusFilter: RuleStatusFilter;
  /** Called with the newly chosen status bucket. */
  onStatusFilterChange: (filter: RuleStatusFilter) => void;
  /** The `Conflicts` toggle. */
  showFilter: RuleShowFilter;
  /** Called with the newly chosen `Show` bucket. */
  onShowFilterChange: (filter: RuleShowFilter) => void;
  /** The count on each pill, or `null` when none can be stated yet. */
  counts: RuleFilterCounts | null;
  /** Reset both axes. */
  onClear: () => void;
  /** Close the card (Escape). */
  onClose: () => void;
}

/** Renders the Rules rung's filter card. */
const RulesFilterPanel: React.FC<RulesFilterPanelProps> = ({
  id,
  statusFilter,
  onStatusFilterChange,
  showFilter,
  onShowFilterChange,
  counts,
  onClear,
  onClose,
}) => {
  const statusLabelId = useId();
  const conflictsLabelId = useId();
  const conflictsHintId = useId();
  const conflicts = counts?.conflicts ?? null;
  const conflictsOn = showFilter === 'conflicts';
  const conflictsReason = conflictsOn ? undefined : conflictsUncheckedReason(statusFilter);
  const anyOn = countActiveRuleFilters({ statusFilter, showFilter }) > 0;

  return (
    <div
      id={id}
      className="animate-rise-in mt-(--sp-field) flex items-start gap-(--sp-inline) border-t border-neutral-100 pt-(--sp-field)"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="min-w-0 flex-1 space-y-(--sp-field)">
        <div
          className="flex items-baseline gap-(--sp-inline)"
          role="group"
          aria-labelledby={statusLabelId}
        >
          <span id={statusLabelId} className="w-12 shrink-0 text-xs font-medium text-neutral-600">
            Status
          </span>
          <div className="flex min-w-0 flex-wrap gap-(--sp-inline)">
            {RULE_STATUS_OPTIONS.map((option) => {
              const active = statusFilter === option.value;
              const count = counts?.status[option.value];
              return (
                <FilterPill
                  key={option.value}
                  active={active}
                  onClick={() => onStatusFilterChange(option.value)}
                  disabled={count === 0 && !active}
                >
                  {counted(option.label, count)}
                </FilterPill>
              );
            })}
          </div>
        </div>

        <div
          className="flex items-baseline gap-(--sp-inline)"
          role="group"
          aria-labelledby={conflictsLabelId}
        >
          <span
            id={conflictsLabelId}
            className="w-12 shrink-0 text-xs font-medium text-neutral-600"
          >
            Show
          </span>
          <div className="flex min-w-0 flex-wrap gap-(--sp-inline)">
            {/* The count is rules with a conflict, where a row's badge counts the
                conflicts one rule has; the description says which. */}
            <span id={conflictsHintId} className="sr-only">
              Rules with a conflict
            </span>
            <FilterPill
              active={conflictsOn}
              onClick={() => onShowFilterChange(conflictsOn ? 'all' : 'conflicts')}
              disabled={!conflictsReason && conflicts === 0 && !conflictsOn}
              unavailableReason={conflictsReason}
              describedBy={conflictsHintId}
            >
              {counted('Conflicts', conflicts)}
            </FilterPill>
          </div>
        </div>
      </div>

      {anyOn && (
        <Button variant="ghost" size="xs" onClick={onClear}>
          Clear
        </Button>
      )}
    </div>
  );
};

export default RulesFilterPanel;
