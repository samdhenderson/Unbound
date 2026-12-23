/**
 * @module sidepanel/components/flows/FlowsListRung
 * @description The Flows section's root: the search strip, what is missing from the list or
 * from the search inside steps, then the list.
 *
 * @remarks
 * - An incomplete list says so above the rows, so no empty result is read without it.
 * - It stays mounted and hidden behind a flow's page, which keeps the search, the filters and
 *   the row focus returns to.
 *
 * @see docs/page-shell.md
 */
import React, { useCallback, useId, useMemo, useRef, useState } from 'react';
import { AlertMessage, Button, DetailSection, FilterToggle, Input, Rung } from '../shared';
import Icon from '../shared/Icon';
import WithheldMark from '../rules/builder/preview/WithheldMark';
import type { ReadFailure } from '../../../shared/readFailure';
import type { ViewStackTransition } from '../../hooks/useViewStack';
import type { FlowListRow } from '../../flows/flowModel';
import { useFlowsStore } from '../../flows/flowsStore';
import { readCoverage } from '../../flows/readCoverage';
import { countUnreadFields } from '../../flows/unreadFields';
import FlowsFailureAlert from './FlowsFailureAlert';
import FlowsFilterPanel from './FlowsFilterPanel';
import FlowsListActionBar from './FlowsListActionBar';
import FlowsListPanel from './FlowsListPanel';
import FlowsNotLoaded from './FlowsNotLoaded';
import FlowsReadPrompt from './FlowsReadPrompt';
import OffFlowsOffer from './OffFlowsOffer';
import { flowTotal, listGapText, noMatchText, notSearchedText } from './flowsListClaims';
import { useFlowsListState } from './useFlowsListState';
import { workflowsTabAction } from './workflowsTabAction';

/** Props for {@link FlowsListRung}. */
export interface FlowsListRungProps {
  /** Whether a flow's page is pushed over the list. */
  hidden: boolean;
  transition: ViewStackTransition;
  /** Whether the panel knows which org it is on. */
  hasOrg: boolean;
  onOpenFlow: (row: FlowListRow) => void;
}

/** The flows list in every state it can be in. */
const FlowsListRung: React.FC<FlowsListRungProps> = ({
  hidden,
  transition,
  hasOrg,
  onOpenFlow,
}) => {
  const { tab, list, contents, readingAll, openWorkflows, loadList, readAll } = useFlowsStore();
  const catalog = list.status === 'ready' ? list.catalog : null;
  const view = useFlowsListState(catalog, contents);
  const { searched, filters, activeFilters, rows, sort } = view;

  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const toggleRef = useRef<React.ComponentRef<'button'>>(null);
  const closeFilters = useCallback(() => {
    setFiltersOpen(false);
    toggleRef.current?.focus();
  }, []);

  const coverage = useMemo(
    () => (catalog ? readCoverage(catalog, contents) : null),
    [catalog, contents],
  );
  const unreadFields = useMemo(
    () => (catalog ? countUnreadFields(catalog, contents).flows : 0),
    [catalog, contents],
  );
  const flowFailures = useMemo(() => {
    const failures: ReadFailure[] = [];
    if (!catalog) return failures;
    for (const [flowId, state] of contents) {
      if (state.status === 'failed' && catalog.flows.has(flowId)) failures.push(state.failure);
    }
    return failures;
  }, [catalog, contents]);

  const enter = transition === 'pop' ? 'pop' : null;

  if (list.status !== 'ready' || !catalog || !coverage || !view.counts) {
    return (
      <Rung layout="column" hidden={hidden} enter={enter}>
        {list.status !== 'ready' && (
          <FlowsNotLoaded
            list={list}
            tab={tab}
            hasOrg={hasOrg}
            onLoad={() => void loadList()}
            onOpenWorkflows={openWorkflows}
          />
        )}
      </Rung>
    );
  }

  const narrowed = searched !== '' || activeFilters > 0;
  const reading = readingAll !== null;
  // What a search inside steps still needs, stated only while there is a search.
  const searchingSteps = searched !== '' && !reading;
  const unread = coverage.unread.length;
  const tabAction = workflowsTabAction(tab, openWorkflows);
  const gapText = listGapText(catalog);
  const readRest = () => void readAll();
  const evidence = { catalog, coverage, unreadFields };
  // With no rows the empty state says it.
  const notSearched = searched !== '' && rows.length > 0 ? notSearchedText(evidence) : null;

  return (
    <Rung
      layout="column"
      hidden={hidden}
      enter={enter}
      strip={
        <FlowsListActionBar
          search={
            <>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    type="search"
                    value={view.query}
                    onChange={view.setQuery}
                    placeholder="Search flows"
                    size="lg"
                    icon={<Icon type="search" size="md" />}
                  />
                </div>
                <FilterToggle
                  open={filtersOpen}
                  activeCount={activeFilters}
                  onToggle={() => setFiltersOpen((open) => !open)}
                  size="lg"
                  controls={filtersId}
                  buttonRef={toggleRef}
                />
              </div>
              {filtersOpen && (
                <FlowsFilterPanel
                  id={filtersId}
                  filters={filters}
                  onChange={view.setFilters}
                  counts={view.counts}
                  complete={catalog.complete}
                  onClear={activeFilters > 0 ? view.clearFilters : undefined}
                  onClose={closeFilters}
                />
              )}
            </>
          }
        />
      }
    >
      {list.refreshFailure && (
        <FlowsFailureAlert
          subject="The flows did not reload."
          failures={[list.refreshFailure]}
          tab={tab}
          onRetry={() => void loadList()}
          onOpenWorkflows={openWorkflows}
        />
      )}
      {catalog.failedFolders.size > 0 && (
        <FlowsFailureAlert
          subject={`${catalog.failedFolders.size.toLocaleString()} of ${catalog.folders.size.toLocaleString()} folders did not load.`}
          failures={[...catalog.failedFolders.values()]}
          tab={tab}
          onRetry={() => void loadList()}
          onOpenWorkflows={openWorkflows}
        />
      )}
      {gapText && <AlertMessage live="status" message={{ text: gapText, type: 'warning' }} />}
      {searchingSteps && flowFailures.length > 0 && (
        <FlowsFailureAlert
          subject={`${flowFailures.length.toLocaleString()} of ${coverage.total.toLocaleString()} flows did not load.`}
          failures={flowFailures}
          tab={tab}
          // With flows still unread, Read flows below asks for these too, at a stated cost.
          onRetry={unread === 0 ? readRest : undefined}
          onOpenWorkflows={openWorkflows}
        />
      )}
      {searchingSteps && unread > 0 && (
        <DetailSection title="Inside steps">
          {tab.status === 'ready' ? (
            <FlowsReadPrompt requests={unread + flowFailures.length} onRead={readRest} />
          ) : (
            <div className="flex items-center justify-between gap-3">
              <WithheldMark word="Not read" />
              {tabAction && (
                <Button size="sm" variant="secondary" onClick={tabAction.onClick}>
                  {tabAction.label}
                </Button>
              )}
            </div>
          )}
        </DetailSection>
      )}
      {searchingSteps && unread === 0 && <OffFlowsOffer count={coverage.offUnread.length} />}
      {notSearched && <p className="text-xs text-neutral-600">{notSearched}</p>}
      <FlowsListPanel
        rows={rows}
        total={searched !== '' && reading ? null : flowTotal(catalog)}
        criteria={JSON.stringify([searched, filters])}
        sort={sort}
        onSortChange={view.setSort}
        onOpenFlow={onOpenFlow}
        empty={
          narrowed
            ? noMatchText({ ...evidence, list, query: searched, reading })
            : { title: catalog.complete ? 'Workflows listed no flows' : 'No flows loaded' }
        }
        onClear={narrowed ? view.clearSearchAndFilters : undefined}
      />
    </Rung>
  );
};

export default FlowsListRung;
