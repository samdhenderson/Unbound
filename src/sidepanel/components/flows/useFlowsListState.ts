/**
 * @module sidepanel/components/flows/useFlowsListState
 * @description The flows list's search, filters and sort, and the rows they leave. Held in
 * memory only: a search can hold text copied out of a step.
 *
 * @see docs/state-management.md
 */
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import type { FlowFilters, FlowListRow, FlowSort } from '../../flows/flowModel';
import type { FlowContentState, FlowsCatalog } from '../../flows/flowsStore';
import { filterCounts, listRows } from '../../flows/listRows';

const NO_FILTERS: FlowFilters = { status: 'all', helpersOnly: false, app: null };
const NO_ROWS: FlowListRow[] = [];
const NO_CONTENTS: ReadonlyMap<number, FlowContentState> = new Map();

/** What {@link useFlowsListState} returns. */
export interface FlowsListView {
  /** The field's text, as typed. */
  query: string;
  setQuery: (query: string) => void;
  /** The trimmed search the rows answer. It can trail the field while a long list filters. */
  searched: string;
  filters: FlowFilters;
  setFilters: (filters: FlowFilters) => void;
  /** How many filters are on: the number on the strip's toggle. */
  activeFilters: number;
  sort: FlowSort;
  setSort: (sort: FlowSort) => void;
  rows: FlowListRow[];
  counts: ReturnType<typeof filterCounts> | null;
  clearFilters: () => void;
  clearSearchAndFilters: () => void;
}

/**
 * Hold the list's view state and work out its rows.
 *
 * @param catalog - The loaded flows, or `null` before a load.
 * @param contents - The steps read so far.
 */
export function useFlowsListState(
  catalog: FlowsCatalog | null,
  contents: ReadonlyMap<number, FlowContentState>,
): FlowsListView {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<FlowFilters>(NO_FILTERS);
  const [sort, setSort] = useState<FlowSort>('folder');
  // Typing stays responsive over thousands of flows: the rows follow the field.
  const searched = useDeferredValue(query).trim();
  // Steps matter only to a search, so without one a landing read does not rebuild the rows.
  const searchedContents = useDeferredValue(searched === '' ? NO_CONTENTS : contents);

  const rows = useMemo(
    () =>
      catalog ? listRows(catalog, searchedContents, { query: searched, filters, sort }) : NO_ROWS,
    [catalog, searchedContents, searched, filters, sort],
  );
  const counts = useMemo(() => (catalog ? filterCounts(catalog) : null), [catalog]);

  const clearFilters = useCallback(() => setFilters(NO_FILTERS), []);
  const clearSearchAndFilters = useCallback(() => {
    setQuery('');
    setFilters(NO_FILTERS);
  }, []);

  const activeFilters =
    (filters.status !== 'all' ? 1 : 0) +
    (filters.helpersOnly ? 1 : 0) +
    (filters.app !== null ? 1 : 0);

  return {
    query,
    setQuery,
    searched,
    filters,
    setFilters,
    activeFilters,
    sort,
    setSort,
    rows,
    counts,
    clearFilters,
    clearSearchAndFilters,
  };
}
