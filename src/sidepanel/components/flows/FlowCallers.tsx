/**
 * @module sidepanel/components/flows/FlowCallers
 * @description A helper's Called by card. Callers can only be found by reading every flow, so
 * none is stated until every flow is read and the list of flows is whole. Until flows that are off
 * are read, the card counts and names flows that are on.
 *
 * @see docs/claims.md
 */
import React, { useMemo } from 'react';
import { readCoverage } from '../../flows/readCoverage';
import { useFlowsStore, type FlowsCatalog } from '../../flows/flowsStore';
import { countUnreadFields } from '../../flows/unreadFields';
import { DetailSection, LoadingSpinner } from '../shared';
import FlowChain from './FlowChain';
import FlowsReadFailure from './FlowsReadFailure';
import FlowsReadOffer from './FlowsReadOffer';
import OffFlowsOffer from './OffFlowsOffer';
import { listGapText } from './flowsListClaims';

const COVERS =
  'Only calls from other flows are detected — a start from outside Workflows is not listed.';

/** What the list of flows is missing, or `null` when it is whole. */
function listGap(catalog: FlowsCatalog): string | null {
  if (catalog.complete) return null;
  const folders = catalog.failedFolders.size;
  if (folders > 0) {
    return `${folders.toLocaleString()} ${folders === 1 ? 'folder' : 'folders'} did not load, so this list is not complete.`;
  }
  const unlisted = catalog.unlistedFlowIds?.length ?? 0;
  if (unlisted > 0) {
    return `${unlisted.toLocaleString()} ${unlisted === 1 ? 'flow is' : 'flows are'} in no folder or project listed for you, so this list is not complete.`;
  }
  return catalog.unlistedFlowIds === null
    ? 'Workflows did not confirm how many flows the org has, so this list is not settled.'
    : listGapText(catalog);
}

/** A connector helper can also fill a card's fields, which is not a call from another flow. */
const PROJECT_HELPER =
  'A connector can also use this helper to fill its dropdowns and fields. Those uses are not read, so this list is not settled.';

/** Flows whose own calls were not all read, or `null` when there are none. */
function unreadCallsText(flows: number): string | null {
  if (flows === 0) return null;
  return `${flows.toLocaleString()} ${flows === 1 ? 'flow holds' : 'flows hold'} a flow field the panel does not read, so this list is not settled.`;
}

interface FlowCallersProps {
  flowId: number;
  catalog: FlowsCatalog;
  onOpenFlow: (flowId: number) => void;
}

const FlowCallers: React.FC<FlowCallersProps> = ({ flowId, catalog, onOpenFlow }) => {
  const { list, contents: all, readingAll, readAll } = useFlowsStore();
  const { total, read, failed, unread, offUnread } = readCoverage(catalog, all);
  const onOnly = offUnread.length > 0;
  // An off flow read on its own page would make the count neither one thing nor the other.
  const contents = useMemo(
    () => (onOnly ? new Map([...all].filter(([id]) => catalog.flows.get(id)?.on)) : all),
    [all, catalog, onOnly],
  );
  const listing = list.status === 'ready' && list.refreshing;
  const notReloaded = list.status === 'ready' && list.refreshFailure !== undefined;
  const reading = readingAll !== null || listing;
  const waiting = !reading && unread.length > 0;
  const offer = waiting ? (
    <FlowsReadOffer requests={unread.length + failed} onRead={() => void readAll()} />
  ) : reading ? undefined : (
    <OffFlowsOffer count={offUnread.length} />
  );

  const folderId = catalog.flows.get(flowId)?.folderId;
  const inProject = folderId !== undefined && catalog.folders.get(folderId)?.inProject === true;

  const states = [...catalog.flows.keys()].map((id) => contents.get(id));
  // Callers met while another chain was read, or before a stopped read.
  const known = states.some(
    (state) =>
      state?.status === 'read' &&
      state.content.steps.some((step) =>
        step.fields.some(({ value }) => value.kind === 'flow' && value.flowId === flowId),
      ),
  );
  if (waiting && !known) return <DetailSection title="Called by">{offer}</DetailSection>;

  const failure = waiting ? undefined : states.find((state) => state?.status === 'failed');
  const gap = waiting
    ? `Read ${read.toLocaleString()} of ${total.toLocaleString()} flows, so this list is not complete.`
    : notReloaded
      ? 'The flows did not reload, so this list is not settled.'
      : (listGap(catalog) ??
        unreadCallsText(countUnreadFields(catalog, contents).callers) ??
        (inProject ? PROJECT_HELPER : null));
  const settled = !reading && failed === 0 && gap === null;

  return (
    <FlowChain
      rootId={flowId}
      direction="callers"
      catalog={catalog}
      contents={contents}
      settled={settled}
      onOnly={onOnly}
      onOpenFlow={onOpenFlow}
      note={COVERS}
      none={
        settled
          ? onOnly
            ? 'No flow that is on calls this one.'
            : 'No flow you can see calls this one.'
          : undefined
      }
      notice={
        reading ? (
          !known && (
            <LoadingSpinner
              size="sm"
              message={listing ? 'Listing flows…' : 'Reading flows…'}
              centered
            />
          )
        ) : (
          <>
            {failure?.status === 'failed' && (
              <FlowsReadFailure
                subject={`${failed.toLocaleString()} of ${total.toLocaleString()} flows did not load.`}
                failure={failure.failure}
                requests={failed}
                onRetry={() => void readAll()}
              />
            )}
            {gap && <p className="text-sm text-neutral-600">{gap}</p>}
          </>
        )
      }
      offer={offer}
    />
  );
};

export default FlowCallers;
