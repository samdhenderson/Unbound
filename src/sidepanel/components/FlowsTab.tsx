/**
 * @module sidepanel/components/FlowsTab
 * @description The Flows section: every Okta Workflows flow in one searchable list, and each
 * flow's page. Read-only.
 *
 * @remarks
 * - The reads and what they returned live in `FlowsProvider`, which a group's page shares. This
 *   tab owns the view: the search, the stack of open flows, and the header.
 * - A flow asked for elsewhere waits for the list, then opens one level deep.
 *
 * @see docs/page-shell.md
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PageHeader } from './shared';
import FlowDetailView from './flows/FlowDetailView';
import FlowsListRung from './flows/FlowsListRung';
import { flowIdentity } from './flows/flowIdentity';
import { useFlowsStore } from '../flows/flowsStore';
import type { FlowListRow } from '../flows/flowModel';
import { useRefreshSubject } from '../hooks/useRefreshSubject';
import { useScrollPreservation } from '../hooks/useScrollPreservation';
import { useViewStack } from '../hooks/useViewStack';

/** Props for {@link FlowsTab}. */
export interface FlowsTabProps {
  /** Whether this is the section on screen. It stays mounted while hidden. */
  isActive: boolean;
  /** The org the panel is on, or `null` when there is none. */
  oktaOrigin: string | null;
  /** The panel's one scroller, so the list comes back to where it was left. */
  scrollRootRef?: React.RefObject<HTMLElement | null>;
}

interface FlowEntry {
  id: number;
  name: string;
}

const entryLabel = (entry: FlowEntry) => entry.name;
const entryKey = (entry: FlowEntry) => String(entry.id);

const FlowsSection: React.FC<FlowsTabProps> = ({ isActive, oktaOrigin, scrollRootRef }) => {
  const { list, contents, loadList, requestedFlowId, clearRequestedFlow } = useFlowsStore();
  const catalog = list.status === 'ready' ? list.catalog : null;

  const viewRef = useRef<HTMLDivElement>(null);
  const nav = useViewStack<FlowEntry>({
    rootLabel: 'Flows',
    getLabel: entryLabel,
    getKey: entryKey,
    viewRef,
  });
  const { push, reset } = nav;
  const captureListScroll = useScrollPreservation(scrollRootRef ?? viewRef, nav.isRoot);

  const pushed = nav.currentEntry;
  const flow = pushed && catalog?.flows.get(pushed.id);
  const identity = flow ? flowIdentity(flow, contents.get(flow.id)) : undefined;

  const openRow = useCallback(
    ({ flow: opened }: FlowListRow) => {
      captureListScroll();
      push({ id: opened.id, name: opened.name });
    },
    [captureListScroll, push],
  );
  // A flow no folder listed has no name to show, so it has no page.
  const openFromPage = useCallback(
    (flowId: number) => {
      const target = catalog?.flows.get(flowId);
      if (target) push({ id: target.id, name: target.name });
    },
    [catalog, push],
  );

  useEffect(() => {
    if (requestedFlowId === null || !catalog) return;
    const target = catalog.flows.get(requestedFlowId);
    if (target) {
      captureListScroll();
      reset();
      push({ id: target.id, name: target.name });
    }
    clearRequestedFlow();
  }, [requestedFlowId, catalog, captureListScroll, reset, push, clearRequestedFlow]);

  useRefreshSubject('the flows list', () => void loadList(), isActive);

  return (
    <div className="tab-content active" style={{ fontFamily: 'var(--font-primary)', padding: 0 }}>
      <PageHeader
        title={pushed ? (flow?.name ?? pushed.name) : 'Flows'}
        onBack={pushed ? nav.pop : undefined}
        sticky={isActive}
        tabId="flows"
        isActive={isActive}
        descriptor={identity}
        trail={nav.trail}
      />
      <FlowsListRung
        hidden={!nav.isRoot}
        transition={nav.transition}
        hasOrg={oktaOrigin !== null}
        onOpenFlow={openRow}
      />
      {pushed && (
        <div
          key={pushed.id}
          ref={viewRef}
          tabIndex={-1}
          className={`mx-auto max-w-7xl px-(--sp-gutter) py-(--sp-gutter) focus:outline-none ${
            nav.transition === 'pop' ? 'animate-pop-in' : 'animate-push-in'
          }`}
        >
          <FlowDetailView
            flowId={pushed.id}
            onOpenFlow={openFromPage}
            isActive={isActive}
            hasOrg={oktaOrigin !== null}
          />
        </div>
      )}
    </div>
  );
};

/** The Flows section, started over when the panel moves to another org. */
const FlowsTab: React.FC<FlowsTabProps> = (props) => {
  // A lost connection keeps the last org, so a dropped tab does not close an open flow.
  const [org, setOrg] = useState(props.oktaOrigin);
  if (props.oktaOrigin !== null && props.oktaOrigin !== org) setOrg(props.oktaOrigin);
  return <FlowsSection key={org} {...props} />;
};

export default FlowsTab;
