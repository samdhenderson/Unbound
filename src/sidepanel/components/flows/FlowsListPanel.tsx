/**
 * @module sidepanel/components/flows/FlowsListPanel
 * @description The loaded flows list: its count and sort, then the rows, or what an empty
 * result means.
 *
 * @remarks
 * - The first number is every match, not the rows mounted so far. Rows mount 50 at a time.
 *
 * @see docs/component-primitives.md
 */
import React from 'react';
import { Button, EmptyState, ListCountRow, Select } from '../shared';
import { useStaggerReveal } from '../../hooks/useStaggerReveal';
import type { FlowListRow, FlowSort } from '../../flows/flowModel';
import FlowRow from './FlowRow';
import { useRowWindow } from './useRowWindow';

const SORT_OPTIONS: { value: FlowSort; label: string }[] = [
  { value: 'folder', label: 'Sort: Folder' },
  { value: 'name', label: 'Sort: Name' },
  { value: 'edited', label: 'Sort: Steps edited' },
];

/** Props for {@link FlowsListPanel}. */
export interface FlowsListPanelProps {
  rows: FlowListRow[];
  /** Every flow there is; `null` while that number, or the search, is not settled. */
  total: number | null;
  /** The search and filters as one string: a change shows the first rows again. */
  criteria: string;
  sort: FlowSort;
  onSortChange: (sort: FlowSort) => void;
  onOpenFlow: (row: FlowListRow) => void;
  /** What no rows means. */
  empty: { title: string; description?: string };
  /** Clear the search and filters; absent when neither is on. */
  onClear?: () => void;
}

/** The list region once flows have loaded. */
const FlowsListPanel: React.FC<FlowsListPanelProps> = ({
  rows,
  total,
  criteria,
  sort,
  onSortChange,
  onOpenFlow,
  empty,
  onClear,
}) => {
  const setStaggerRef = useStaggerReveal();
  const { visible, next, loadMore, sentinelRef } = useRowWindow(rows.length, `${sort} ${criteria}`);

  return (
    <div className="min-h-[400px]" data-testid="flows-list">
      <ListCountRow
        shown={rows.length}
        of={total ?? undefined}
        controls={
          <Select
            size="sm"
            fullWidth={false}
            ariaLabel="Sort flows"
            value={sort}
            onChange={(value) => onSortChange(value as FlowSort)}
            options={SORT_OPTIONS}
          />
        }
        testId="flows-count-line"
      />
      {rows.length === 0 ? (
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
          <div ref={setStaggerRef} className="rise-in-stagger space-y-(--sp-rung)">
            {rows.slice(0, visible).map((row) => (
              <div key={row.flow.id}>
                <FlowRow row={row} onOpen={() => onOpenFlow(row)} />
              </div>
            ))}
          </div>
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
