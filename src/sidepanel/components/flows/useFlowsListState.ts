/**
 * @module sidepanel/components/flows/useFlowsListState
 * @description The flows list's search, filters, sort and open folders, and the rows they leave.
 * Held in memory only: a search can hold text copied out of a step.
 *
 * @see docs/state-management.md
 */
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import {
  NO_FILTERS,
  type FlowFilters,
  type FlowListRow,
  type FlowSort,
} from '../../flows/flowModel';
import type { FlowContentState, FlowsCatalog } from '../../flows/flowsStore';
import {
  filterCounts,
  filterFlows,
  findFlows,
  type FlowFilterCounts,
  type FoundFlow,
} from '../../flows/listRows';

const NOTHING_FOUND: FoundFlow[] = [];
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
  counts: FlowFilterCounts | null;
  /** How many flows these apps would leave, with everything else as it is. */
  countWithApps: (apps: readonly string[]) => number;
  openFolders: ReadonlySet<number>;
  toggleFolder: (folderId: number) => void;
  /** Filter by one folder, opened, or by none. */
  chooseFolder: (folderId: number | null) => void;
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
  const [chosen, setFilters] = useState<FlowFilters>(NO_FILTERS);
  const [sort, setSort] = useState<FlowSort>('name');
  const [openFolders, setOpenFolders] = useState<ReadonlySet<number>>(new Set());
  // Typing stays responsive over thousands of flows: the rows follow the field.
  const searched = useDeferredValue(query).trim();
  // Steps matter only to a search, so without one a landing read does not rebuild the rows.
  const searchedContents = useDeferredValue(searched === '' ? NO_CONTENTS : contents);

  // A folder that a reload no longer lists would filter by something no one can see.
  const gone = chosen.folderId !== null && !!catalog && !catalog.folders.has(chosen.folderId);
  const filters = useMemo(() => (gone ? { ...chosen, folderId: null } : chosen), [chosen, gone]);

  const found = useMemo(
    () => (catalog ? findFlows(catalog, searchedContents, searched, sort) : NOTHING_FOUND),
    [catalog, searchedContents, searched, sort],
  );
  const rows = useMemo(() => filterFlows(found, filters), [found, filters]);
  const counts = useMemo(
    () => (catalog ? filterCounts(catalog, found, filters) : null),
    [catalog, found, filters],
  );
  const countWithApps = useCallback(
    (apps: readonly string[]) => filterFlows(found, { ...filters, apps }).length,
    [found, filters],
  );

  const toggleFolder = useCallback(
    (folderId: number) =>
      setOpenFolders((was) => {
        const now = new Set(was);
        if (!now.delete(folderId)) now.add(folderId);
        return now;
      }),
    [],
  );
  const chooseFolder = useCallback((folderId: number | null) => {
    setFilters((was) => ({ ...was, folderId }));
    if (folderId !== null) setOpenFolders((was) => new Set(was).add(folderId));
  }, []);
  const clearFilters = useCallback(() => setFilters(NO_FILTERS), []);
  const clearSearchAndFilters = useCallback(() => {
    setQuery('');
    setFilters(NO_FILTERS);
  }, []);

  const activeFilters =
    (filters.status !== 'all' ? 1 : 0) +
    (filters.type !== 'all' ? 1 : 0) +
    (filters.apps.length > 0 ? 1 : 0) +
    (filters.folderId !== null ? 1 : 0);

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
    countWithApps,
    openFolders,
    toggleFolder,
    chooseFolder,
    clearFilters,
    clearSearchAndFilters,
  };
}
