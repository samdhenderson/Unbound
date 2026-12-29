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
import React, { useMemo, useRef, useState } from 'react';
import { AlertMessage, Button, DetailSection, FilterChip, Rung } from '../shared';
import WithheldMark from '../rules/builder/preview/WithheldMark';
import type { ReadFailure } from '../../../shared/readFailure';
import type { ViewStackTransition } from '../../hooks/useViewStack';
import type { FlowListRow } from '../../flows/flowModel';
import { useFlowsStore } from '../../flows/flowsStore';
import { readCoverage } from '../../flows/readCoverage';
import { countUnreadFields } from '../../flows/unreadFields';
import FlowsFailureAlert from './FlowsFailureAlert';
import FlowsFilterControls from './FlowsFilterControls';
import FlowsListActionBar from './FlowsListActionBar';
import FlowsListPanel from './FlowsListPanel';
import FlowsNotLoaded from './FlowsNotLoaded';
import FlowsReadPrompt from './FlowsReadPrompt';
import OffFlowsOffer from './OffFlowsOffer';
import SavedFlowsLine from './SavedFlowsLine';
import SearchedGroup from './SearchedGroup';
import { filterChips } from './flowFilterWords';
import {
  failedFoldersText,
  flowTotal,
  listGapText,
  noMatchText,
  notSearchedText,
} from './flowsListClaims';
import { useFlowsLayout } from './useFlowsLayout';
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

const takeFocus = (element: HTMLElement | null) => element?.focus();

/** The flows list in every state it can be in. */
const FlowsListRung: React.FC<FlowsListRungProps> = ({
  hidden,
  transition,
  hasOrg,
  onOpenFlow,
}) => {
  const { tab, list, contents, readingAll, openWorkflows, loadList, readAll, clearSaved } =
    useFlowsStore();
  const catalog = list.status === 'ready' ? list.catalog : null;
  const view = useFlowsListState(catalog, contents);
  const { searched, filters, activeFilters, rows } = view;
  const [layout, setLayout] = useFlowsLayout();

  const toggleRef = useRef<React.ComponentRef<'button'>>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [cleared, setCleared] = useState<'whole' | 'partly' | null>(null);
  const clear = () => void clearSaved().then((whole) => setCleared(whole ? 'whole' : 'partly'));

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
        {cleared && (
          // The pressed button is gone, so focus comes here.
          <div key={cleared} ref={takeFocus} tabIndex={-1} className="outline-none">
            <AlertMessage
              live={cleared === 'whole' ? 'status' : 'alert'}
              {...(cleared === 'whole'
                ? { message: { type: 'success', text: 'Saved flows cleared.' } }
                : {
                    message: {
                      type: 'danger',
                      text: 'Some saved flows were not cleared from Chrome.',
                    },
                    action: { label: 'Retry', onClick: clear },
                  })}
            />
          </div>
        )}
        {list.status !== 'ready' && (
          <FlowsNotLoaded
            list={list}
            tab={tab}
            hasOrg={hasOrg}
            onLoad={() => {
              setCleared(null);
              void loadList();
            }}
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
  const allSearched = unread === 0 && coverage.failed === 0 && coverage.offUnread.length === 0;
  const chips = filterChips(filters, catalog);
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
            <FlowsFilterControls
              catalog={catalog}
              view={view}
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              toggleRef={toggleRef}
              searchRef={searchRef}
              counting={searched !== '' && reading}
              settled={catalog.complete && !catalog.namesOnly && (searched === '' || allSearched)}
            />
          }
        />
      }
    >
      <SavedFlowsLine
        readAt={catalog.readAt}
        refreshing={list.refreshing}
        action={
          tab.status === 'ready'
            ? { label: 'Refresh', icon: 'refresh', onClick: () => void loadList() }
            : (tabAction ?? undefined)
        }
        onClear={clear}
      />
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
          subject={failedFoldersText(catalog)}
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
      <SearchedGroup query={searched} />
      {notSearched && <p className="text-xs text-neutral-600">{notSearched}</p>}
      {chips.length > 0 && !filtersOpen && (
        <ul aria-label="Filters in force" className="flex flex-wrap gap-(--sp-inline)">
          {chips.map(({ label, without }) => (
            <li key={label} className="max-w-full">
              <FilterChip
                label={label}
                onRemove={() => {
                  view.setFilters(without);
                  toggleRef.current?.focus();
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <FlowsListPanel
        catalog={catalog}
        view={view}
        layout={layout}
        onLayoutChange={setLayout}
        total={searched !== '' && reading ? null : flowTotal(catalog)}
        onOpenFlow={onOpenFlow}
        empty={
          narrowed
            ? noMatchText({ ...evidence, list, query: searched, reading })
            : { title: catalog.complete ? 'Workflows listed no flows' : 'No flows loaded' }
        }
        onClear={
          narrowed
            ? () => {
                view.clearSearchAndFilters();
                searchRef.current?.focus();
              }
            : undefined
        }
      />
    </Rung>
  );
};

export default FlowsListRung;
