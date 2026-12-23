/**
 * @module sidepanel/components/flows/FlowsListPanel
 * @description The loaded flows list: its count, view and sort, then the flows by folder or in
 * one run, or what an empty result means.
 *
 * @remarks
 * - The first number is every match, not the rows mounted so far. Rows mount 50 at a time.
 * - Folders is a tree until a search or a filter narrows it, then only folders with matches. The
 *   folder filter alone starts the tree at that folder.
 *
 * @see docs/component-primitives.md
 */
import React, { useMemo } from 'react';
import { Button, EmptyState, FilterPill, ListCountRow, Select } from '../shared';
import { useStaggerReveal } from '../../hooks/useStaggerReveal';
import type { FlowListRow, FlowSort, FlowsLayout } from '../../flows/flowModel';
import type { FlowsCatalog } from '../../flows/flowsStore';
import { folderTreeOf, layOutTree, type FolderNode } from '../../flows/folderTree';
import { groupByFolder } from '../../flows/listRows';
import { folderPathOf } from '../../flows/folderPath';
import FlowGroups from './FlowGroups';
import FlowRow from './FlowRow';
import FlowTree from './FlowTree';
import type { FlowsListView } from './useFlowsListState';
import { useRowWindow } from './useRowWindow';

const LAYOUTS: { value: FlowsLayout; label: string }[] = [
  { value: 'folders', label: 'Folders' },
  { value: 'all', label: 'All flows' },
];

const SORT_OPTIONS: { value: FlowSort; label: string }[] = [
  { value: 'name', label: 'Sort: Name' },
  { value: 'edited', label: 'Sort: Steps edited' },
];

/** Props for {@link FlowsListPanel}. */
export interface FlowsListPanelProps {
  catalog: FlowsCatalog;
  view: Pick<
    FlowsListView,
    | 'rows'
    | 'searched'
    | 'filters'
    | 'sort'
    | 'setSort'
    | 'openFolders'
    | 'toggleFolder'
    | 'chooseFolder'
  >;
  layout: FlowsLayout;
  onLayoutChange: (layout: FlowsLayout) => void;
  /** Every flow there is; `null` while that number, or the search, is not settled. */
  total: number | null;
  onOpenFlow: (row: FlowListRow) => void;
  /** What no rows means. */
  empty: { title: string; description?: string };
  /** Clear the search and filters; absent when neither is on. */
  onClear?: () => void;
}

/** The tree's parts, or the one folder the list is filtered to. */
function treeRoots(catalog: FlowsCatalog, folderId: number | null) {
  const tree = folderTreeOf(catalog);
  const only = folderId === null ? undefined : tree.byId.get(folderId);
  if (only) {
    const parents = folderPathOf(catalog, only.id)?.slice(0, -1) ?? [];
    return [{ title: parents.join(' › ') || null, nodes: [only] }];
  }
  return [
    { title: null, nodes: tree.folders },
    { title: 'Connector projects', nodes: tree.projects },
    { title: 'Parent folder did not load', nodes: tree.unplaced },
  ];
}

/** The list region once flows have loaded. */
const FlowsListPanel: React.FC<FlowsListPanelProps> = ({
  catalog,
  view,
  layout,
  onLayoutChange,
  total,
  onOpenFlow,
  empty,
  onClear,
}) => {
  const { rows, searched, filters, sort, openFolders } = view;
  const setStaggerRef = useStaggerReveal();
  const narrowed =
    searched !== '' ||
    filters.status !== 'all' ||
    filters.type !== 'all' ||
    filters.apps.length > 0;
  // An empty folder still has a row in the tree, and folders inside it to open.
  const shape = layout === 'all' ? 'all' : narrowed ? 'groups' : 'tree';

  const roots = useMemo(() => treeRoots(catalog, filters.folderId), [catalog, filters.folderId]);
  const treeRows = useMemo(() => {
    const all: FolderNode[] = roots.flatMap(({ nodes }) => nodes);
    return layOutTree(catalog, all, { open: openFolders, sort, limit: 0 }).total;
  }, [catalog, roots, openFolders, sort]);
  const groups = useMemo(
    () => (shape === 'groups' ? groupByFolder(catalog, rows) : []),
    [shape, catalog, rows],
  );

  const isEmpty = shape === 'tree' ? treeRows === 0 : rows.length === 0;
  // The open folders are left out: opening one must not send the reader back to the first rows.
  const { visible, next, loadMore, sentinelRef } = useRowWindow(
    shape === 'tree' ? treeRows : rows.length,
    JSON.stringify([shape, sort, searched, filters]),
  );
  const sections = useMemo(() => {
    if (shape !== 'tree') return [];
    let left = visible;
    return roots.map(({ title, nodes }) => {
      const laid = layOutTree(catalog, nodes, { open: openFolders, sort, limit: left });
      left = Math.max(0, left - laid.total);
      return { title, folders: laid.folders };
    });
  }, [shape, catalog, roots, openFolders, sort, visible]);

  return (
    <div className="min-h-[400px]" data-testid="flows-list">
      <ListCountRow
        shown={rows.length}
        of={total ?? undefined}
        controls={
          <>
            <div role="group" aria-label="View" className="flex gap-1">
              {LAYOUTS.map(({ value, label }) => (
                <FilterPill
                  key={value}
                  active={layout === value}
                  onClick={() => onLayoutChange(value)}
                >
                  {label}
                </FilterPill>
              ))}
            </div>
            <Select
              size="sm"
              fullWidth={false}
              ariaLabel="Sort flows"
              value={sort}
              onChange={(value) => view.setSort(value as FlowSort)}
              options={SORT_OPTIONS}
            />
          </>
        }
        testId="flows-count-line"
      />
      {isEmpty ? (
        <EmptyState
          icon="search"
          title={empty.title}
          description={empty.description}
          actions={
            onClear
              ? [{ label: 'Clear search and filters', onClick: onClear, variant: 'secondary' }]
              : undefined
          }
        />
      ) : (
        <>
          {shape === 'tree' && (
            <FlowTree
              sections={sections}
              startsAt={filters.folderId}
              onToggle={view.toggleFolder}
              onOnly={view.chooseFolder}
              onOpenFlow={onOpenFlow}
            />
          )}
          {shape === 'groups' && (
            <FlowGroups groups={groups} limit={visible} onOpenFlow={onOpenFlow} />
          )}
          {shape === 'all' && (
            <div ref={setStaggerRef} className="rise-in-stagger space-y-(--sp-rung)">
              {rows.slice(0, visible).map((row) => (
                <div key={row.flow.id}>
                  <FlowRow row={row} onOpen={() => onOpenFlow(row)} />
                </div>
              ))}
            </div>
          )}
          {next > 0 && (
            <>
              <div ref={sentinelRef} aria-hidden="true" className="h-px" />
              <div className="flex justify-end pt-(--sp-rung)">
                <Button variant="secondary" size="sm" onClick={loadMore}>
                  {`Load more (+${next})`}
                </Button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};

export default FlowsListPanel;
