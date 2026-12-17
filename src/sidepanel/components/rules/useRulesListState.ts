/**
 * @module sidepanel/components/rules/useRulesListState
 * @description The Rules list rung's view state (search, the two filter axes, sort) and its
 * TabState round trip: restore on mount, persist on change, and the visit mark on every
 * arrival.
 *
 * @remarks
 * - Also derives the list the rung renders (search, then the two axes, then the sort) and
 *   the count on each filter pill.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormattedRule } from '../../../shared/types';
import {
  restoreRuleFilters,
  ruleFilterCounts,
  ruleMatchesShow,
  ruleMatchesStatus,
  type RuleFilterCounts,
  type RuleShowFilter,
  type RuleStatusFilter,
} from './ruleListFilters';
import { filterRules } from '../../../shared/ruleUtils';
import { sortRules, type RuleSortMode } from '../../../shared/rules/similarity';
import type { RulesDataSnapshot } from '../../hooks/useRulesData';
import { TabStateManager, saveRulesTabState } from '../../../shared/tabState/tabStateManager';
import type { RulesTabState } from '../../../shared/tabState/types';
import { createLogger } from '../../../shared/utils/logger';

const log = createLogger('RulesTab');

/** Options for {@link useRulesListState}. */
interface UseRulesListStateOptions {
  /** Every loaded rule. */
  rules: FormattedRule[];
  /** When the loaded rules were fetched, persisted alongside them. */
  lastFetchTime: string | null;
  /** Restore a persisted rules payload into the data hook. */
  hydrate: (snapshot: RulesDataSnapshot) => void;
  /** Whether the tab is on screen; every arrival records a visit. */
  isActive: boolean;
}

/** What {@link useRulesListState} returns. */
export interface RulesListState {
  /** The search field's text. */
  searchQuery: string;
  /** Set the search field's text. */
  setSearchQuery: (query: string) => void;
  /** The `Status` axis. */
  statusFilter: RuleStatusFilter;
  /** Set the `Status` axis. */
  setStatusFilter: (filter: RuleStatusFilter) => void;
  /** The `Show` axis. */
  showFilter: RuleShowFilter;
  /** Set the `Show` axis. */
  setShowFilter: (filter: RuleShowFilter) => void;
  /** The chosen sort order. */
  sortMode: RuleSortMode;
  /** Set the sort order. */
  setSortMode: (mode: RuleSortMode) => void;
  /**
   * Set once the mount-time persisted-state restore has run, so the deep-link
   * auto-load doesn't race a fetch ahead of the hydrate.
   */
  restoreAttempted: boolean;
  /** The list the rung renders: searched, filtered and sorted. */
  filteredRules: FormattedRule[];
  /** The count on each filter pill, or `null` while no rules are loaded. */
  filterCounts: RuleFilterCounts | null;
  /** Reset the two filter axes. The search and the sort stay. */
  clearFilters: () => void;
  /** Reset the search and the two filter axes. The sort stays. */
  clearSearchAndFilters: () => void;
}

/**
 * Hold the Rules list's view state and keep it in TabState.
 *
 * @param options - See {@link UseRulesListStateOptions}.
 */
export function useRulesListState({
  rules,
  lastFetchTime,
  hydrate,
  isActive,
}: UseRulesListStateOptions): RulesListState {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<RuleStatusFilter>('all');
  const [showFilter, setShowFilter] = useState<RuleShowFilter>('all');
  const [sortMode, setSortMode] = useState<RuleSortMode>('default');
  // Set once the mount-time persisted-state restore has run, so the deep-link
  // auto-load doesn't race a fetch ahead of the hydrate, and a scope request
  // applies *after* (and thus wins over) any restored filter.
  const [restoreAttempted, setRestoreAttempted] = useState(false);

  // Restore persisted rules + UI state on mount.
  useEffect(() => {
    const loadPersistedState = async () => {
      try {
        const savedState = await TabStateManager.loadTabState<RulesTabState>('rules');
        if (savedState) {
          log.debug('Loaded persisted state from TabStateManager');
          hydrate({
            rules: savedState.cachedRules,
            lastFetchTime: savedState.lastFetchTime,
          });
          if (savedState.searchQuery) setSearchQuery(savedState.searchQuery);
          const restored = restoreRuleFilters(savedState);
          setStatusFilter(restored.statusFilter);
          setShowFilter(restored.showFilter);
          if (savedState.sortMode) setSortMode(savedState.sortMode);
        }
      } catch {
        // Throws: a TabStateManager read (chrome.storage.session); no Okta text. Fixed string only.
        log.error('Failed to load persisted state');
      } finally {
        setRestoreAttempted(true);
      }
    };

    loadPersistedState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Record the visit on every arrival, not just the first: the tab is mounted once and
  // then hidden/shown, so a mount-only call would see only the first visit.
  useEffect(() => {
    if (isActive) void TabStateManager.markTabVisited('rules');
  }, [isActive]);

  // Persist rules + UI state whenever they change.
  useEffect(() => {
    if (rules.length > 0) {
      // Throws: a TabStateManager write (chrome.storage.session); no Okta text. Fixed string only.
      saveRulesTabState({
        cachedRules: rules,
        lastFetchTime,
        searchQuery,
        statusFilter,
        showFilter,
        sortMode,
      }).catch(() => log.error('Failed to persist state'));
    }
  }, [rules, lastFetchTime, searchQuery, statusFilter, showFilter, sortMode]);

  const searchedRules = useMemo(() => filterRules(rules, searchQuery), [rules, searchQuery]);

  // Both axes combine, then the chosen sort order (which can pair up similar rules so
  // near-duplicates sit next to each other for review).
  const filteredRules = useMemo(
    () =>
      sortRules(
        searchedRules.filter(
          (r) => ruleMatchesStatus(r, statusFilter) && ruleMatchesShow(r, showFilter),
        ),
        sortMode,
      ),
    [searchedRules, statusFilter, showFilter, sortMode],
  );

  const filterCounts = useMemo(
    () => (rules.length > 0 ? ruleFilterCounts(searchedRules, statusFilter, showFilter) : null),
    [rules.length, searchedRules, statusFilter, showFilter],
  );

  const clearFilters = useCallback(() => {
    setStatusFilter('all');
    setShowFilter('all');
  }, []);
  const clearSearchAndFilters = useCallback(() => {
    setSearchQuery('');
    clearFilters();
  }, [clearFilters]);

  return {
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    showFilter,
    setShowFilter,
    sortMode,
    setSortMode,
    restoreAttempted,
    filteredRules,
    filterCounts,
    clearFilters,
    clearSearchAndFilters,
  };
}
