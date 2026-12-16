/**
 * @module sidepanel/components/rules/RulesListRung
 * @description The Rules tab's root rung: the list strip, the filter pills it discloses, the
 * error and actor notices, and the rule list itself.
 *
 * @remarks
 * - The rung is a `Rung` with the strip in its `strip` slot, the one shape a strip docks in.
 *   Search, the filter toggle, the filter card and the verbs share that sticky band, so the
 *   card opens where the toggle is at any scroll offset.
 * - The rung stays mounted and `hidden` behind a pushed rung, so its disclosure, selection and
 *   filter state survive the round trip.
 */
import React, { useCallback, useId, useRef, useState } from 'react';
import type { ReadFailure } from '../../../shared/readFailure';
import { Rung, type AlertMessageData } from '../shared';
import RulesAlerts from './RulesAlerts';
import RulesFilterPanel, { countActiveRuleFilters } from './RulesFilterPanel';
import RulesSearchRow from './RulesSearchRow';
import RulesListActionBar from './RulesListActionBar';
import RulesListPanel from './RulesListPanel';
import type { FormattedRule } from '../../../shared/types';
import { useRungSelection } from '../../selection/useRungSelection';
import type { ViewStackTransition } from '../../hooks/useViewStack';
import type { RulesListState } from './useRulesListState';

/** How a rule's row is labelled once it is in the selection basket. */
const ruleName = (rule: FormattedRule) => rule.name;

/** Props for {@link RulesListRung}. */
interface RulesListRungProps {
  /** Whether a rung is pushed over the list, which hides it without unmounting it. */
  hidden: boolean;
  /** Direction of the stack's last navigation, for the return animation. */
  transition: ViewStackTransition;
  /** Every loaded rule. */
  rules: FormattedRule[];
  /** Search, filter and sort, and the list they produce. */
  listState: RulesListState;
  /** Whether a rules load is in flight. */
  isLoading: boolean;
  /** Load rules from the empty-state prompt. */
  onLoad: () => void;
  /** How many duplicate sets the loaded rules hold. */
  duplicateSetCount: number;
  /** Push the Duplicates rung. */
  onViewDuplicates: () => void;
  /** Push the condition builder on a new rule. Omitted, the strip offers no verb for it. */
  onNewRule?: () => void;
  /** Open the Export tab on the Group Rules descriptor; absent omits the verb. */
  onExportRules?: () => void;
  /** Push a rule's detail rung. */
  onOpenRule: (rule: FormattedRule) => void;
  /** The requested rule, highlighted in the list. */
  activeRuleId: string | null;
  /** The tab's error banner text, or `null`. */
  error: string | null;
  /** Dismiss the error banner. */
  onDismissError: () => void;
  /** Why the rules load failed, as a reason code, or `null`. */
  loadFailure?: ReadFailure | null;
  /** Load the rules again: the failed load's Retry. */
  onRetryLoad?: () => void;
  /** The last lifecycle write's missing-actor notice, or `null`. */
  actorNotice: AlertMessageData | null;
  /** Dismiss the actor notice. */
  onDismissActorNotice: () => void;
}

/** The Rules list rung. */
const RulesListRung: React.FC<RulesListRungProps> = ({
  hidden,
  transition,
  rules,
  listState,
  isLoading,
  onLoad,
  duplicateSetCount,
  onViewDuplicates,
  onNewRule,
  onExportRules,
  onOpenRule,
  activeRuleId,
  error,
  onDismissError,
  loadFailure,
  onRetryLoad,
  actorNotice,
  onDismissActorNotice,
}) => {
  const {
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    showFilter,
    setShowFilter,
    sortMode,
    setSortMode,
    filterCounts,
  } = listState;
  // Whether the filter card is disclosed: a property of the strip you are looking at
  // rather than of the rules, so it is not persisted into TabState.
  const [showFilters, setShowFilters] = useState(false);
  const filtersId = useId();
  const toggleRef = useRef<React.ComponentRef<'button'>>(null);
  /** Escape inside the card: close it and put focus back on the toggle. */
  const closeFilters = useCallback(() => {
    setShowFilters(false);
    toggleRef.current?.focus();
  }, []);

  // Backed by the shared selection basket rather than local state (`useGroupSelection`'s
  // reference conversion): a rule ticked here is the same basket entry as the same rule
  // ticked anywhere else in the panel. Resolved against the **full** `rules` list, never
  // `filteredRules`, so a pick survives a search or filter change.
  const { selectedIds: selectedRuleIds, toggleSelect: toggleRuleSelect } = useRungSelection(
    'rule',
    rules,
    ruleName,
  );

  return (
    <Rung
      layout="column"
      hidden={hidden}
      enter={transition === 'pop' ? 'pop' : null}
      strip={
        <RulesListActionBar
          search={
            rules.length > 0 ? (
              <>
                <RulesSearchRow
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  filtersOpen={showFilters}
                  onToggleFilters={() => setShowFilters((prev) => !prev)}
                  activeFilterCount={countActiveRuleFilters({ statusFilter, showFilter })}
                  filtersId={filtersId}
                  toggleRef={toggleRef}
                />
                {showFilters && (
                  <RulesFilterPanel
                    id={filtersId}
                    statusFilter={statusFilter}
                    onStatusFilterChange={setStatusFilter}
                    showFilter={showFilter}
                    onShowFilterChange={setShowFilter}
                    counts={filterCounts}
                    onClear={listState.clearFilters}
                    onClose={closeFilters}
                  />
                )}
              </>
            ) : undefined
          }
          duplicateSetCount={duplicateSetCount}
          onViewDuplicates={onViewDuplicates}
          onNewRule={onNewRule}
          onExportRules={onExportRules}
        />
      }
    >
      <RulesAlerts
        error={error}
        onDismissError={onDismissError}
        loadFailure={loadFailure}
        onRetryLoad={onRetryLoad}
        actorNotice={actorNotice}
        onDismissActorNotice={onDismissActorNotice}
      />

      <RulesListPanel
        isLoading={isLoading}
        hasRules={rules.length > 0}
        filteredRules={listState.filteredRules}
        totalCount={rules.length}
        onLoad={onLoad}
        onOpenRule={onOpenRule}
        selectedRuleId={activeRuleId}
        selectedRuleIds={selectedRuleIds}
        onToggleSelect={toggleRuleSelect}
        sortMode={sortMode}
        onSortChange={setSortMode}
        onClearSearchAndFilters={listState.clearSearchAndFilters}
      />
    </Rung>
  );
};

export default RulesListRung;
