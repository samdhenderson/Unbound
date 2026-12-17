/**
 * @module sidepanel/components/rules/RulesListPanel
 * @description The Rules tab's list region: loading, empty, and populated states.
 *
 * @remarks
 * - It wraps a {@link ScrollableList} of {@link RuleCard}s and picks the right empty state: "no
 *   rules loaded" or "nothing matches", whose one button clears the search and filters. The
 *   populated list is staggered in via `.rise-in-stagger`. The list scrolls the page, never a
 *   box of its own: the shell has one scroller (`docs/page-shell.md`).
 * - The count row stays while rules are loaded, `Showing 0 of 22` included, and carries the
 *   sort: it orders the list without narrowing it, so it is not a filter.
 * - Each card opens the rule's own rung, whose verbs live on that rung's `ActionBar`.
 * - Loading draws a row `Skeleton`, not a spinner: cards always load collapsed, and a collapsed
 *   {@link RuleCard} is a fixed `p-4` header, which is what `variant="row" size="lg"` draws.
 *   `Skeleton`'s `label` carries the announcement in a `role="status"` node, so the deep-link
 *   variant ("Loading requested rule…") is still announced and findable by `getByText`.
 * - `selectedRuleIds` and `onToggleSelect` go straight to each `RuleCard`. The caller (`RulesTab`)
 *   owns `useRungSelection('rule', rules, …)` against the full rule list, never `filteredRules`,
 *   so a pick survives a search or filter change.
 */
import React from 'react';
import { Select } from '../shared';
import { useStaggerReveal } from '../../hooks/useStaggerReveal';
import { RULE_SORT_LABELS, type RuleSortMode } from '../../../shared/rules/similarity';
import RuleCard from '../RuleCard';
import EmptyState from '../shared/EmptyState';
import ScrollableList from '../shared/ScrollableList';
import ListCountRow from '../shared/ListCountRow';
import SelectModeScope from '../shared/SelectModeScope';
import { useSelectMode } from '../shared/selectMode';
import Skeleton from '../shared/Skeleton';
import type { FormattedRule } from '../../../shared/types';

interface RulesListPanelProps {
  /** Whether a load is in flight. */
  isLoading: boolean;
  /** Whether any rules are loaded at all (drives the "load" vs "no match" empty state). */
  hasRules: boolean;
  /** Rules after search + filter. */
  filteredRules: FormattedRule[];
  /** How many rules are loaded before search and filter: the count line's denominator. */
  totalCount: number;
  /** Load rules (used by the empty-state action). */
  onLoad: () => void;
  /** Open a rule's detail rung. */
  onOpenRule: (rule: FormattedRule) => void;
  /** Rule id currently being opened (deep-link target), for the arrival flash. */
  selectedRuleId?: string | null;
  /** Ids ticked in the selection basket's `rule` partition. */
  selectedRuleIds: Set<string>;
  /** Toggles a rule's id in the selection basket. */
  onToggleSelect: (ruleId: string) => void;
  /** The list's order. */
  sortMode: RuleSortMode;
  /** Change the list's order. */
  onSortChange: (mode: RuleSortMode) => void;
  /** Clear the search and the filters: the filtered-empty state's way out. */
  onClearSearchAndFilters: () => void;
}

/** Order in which the sort options are offered. */
const SORT_OPTIONS: RuleSortMode[] = ['default', 'similarity', 'name'];

/** Renders the loading / empty / populated states of the rules list. */
const RulesListPanel: React.FC<RulesListPanelProps> = ({
  isLoading,
  hasRules,
  filteredRules,
  totalCount,
  onLoad,
  onOpenRule,
  selectedRuleId,
  selectedRuleIds,
  onToggleSelect,
  sortMode,
  onSortChange,
  onClearSearchAndFilters,
}) => {
  const setStaggerRef = useStaggerReveal();

  const loadingMessage = selectedRuleId ? 'Loading requested rule…' : 'Loading rules...';
  const selectMode = useSelectMode();

  return (
    <div className="min-h-[400px]">
      <SelectModeScope mode={selectMode}>
        {/* The count row every list rung carries. It stays at `Showing 0 of N`, so a
          filtered-empty list still says how much is hidden; Select goes with the rows. */}
        {hasRules && !isLoading && (
          <ListCountRow
            shown={filteredRules.length}
            of={totalCount}
            selected={selectedRuleIds.size}
            selectMode={filteredRules.length > 0 ? selectMode : undefined}
            controls={
              <Select
                size="sm"
                fullWidth={false}
                ariaLabel="Sort rules"
                value={sortMode}
                onChange={(value) => onSortChange(value as RuleSortMode)}
                options={SORT_OPTIONS.map((mode) => ({
                  value: mode,
                  label: `Sort: ${RULE_SORT_LABELS[mode]}`,
                }))}
              />
            }
            testId="rules-count-line"
          />
        )}
        <ScrollableList
          loading={isLoading}
          loadingMessage={loadingMessage}
          skeleton={<Skeleton variant="row" size="lg" count={6} label={loadingMessage} />}
          fillAvailable={false}
          scrolls={false}
          testId="rules-list"
          emptyState={
            !hasRules ? (
              <EmptyState
                icon="list"
                title="No Rules Loaded"
                actions={[{ label: 'Load Rules', onClick: onLoad, variant: 'primary' }]}
              />
            ) : (
              <EmptyState
                icon="search"
                title="No matching rules"
                actions={[
                  {
                    label: 'Clear search and filters',
                    onClick: onClearSearchAndFilters,
                    variant: 'secondary',
                  },
                ]}
              />
            )
          }
        >
          {filteredRules.length > 0 && (
            <div ref={setStaggerRef} className="space-y-(--sp-rung) rise-in-stagger">
              {filteredRules.map((rule) => (
                <div key={rule.id} data-rule-id={rule.id}>
                  <RuleCard
                    rule={rule}
                    onOpenRule={onOpenRule}
                    isHighlighted={selectedRuleId === rule.id}
                    selected={selectedRuleIds.has(rule.id)}
                    onToggleSelect={onToggleSelect}
                  />
                </div>
              ))}
            </div>
          )}
        </ScrollableList>
      </SelectModeScope>
    </div>
  );
};

export default RulesListPanel;
