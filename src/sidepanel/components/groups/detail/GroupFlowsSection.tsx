/**
 * @module sidepanel/components/groups/detail/GroupFlowsSection
 * @description The group page's Flows card: which flows mention this group by id or name. It reads only
 * on a press, and says "none" only for flows it read: those that are on, until the reader asks
 * for the rest. @see docs/claims.md
 */
import React from 'react';
import { AlertMessage, Button, DetailSection, LoadingSpinner } from '../../shared';
import FlowsFailureAlert from '../../flows/FlowsFailureAlert';
import FlowsReadPrompt from '../../flows/FlowsReadPrompt';
import OffFlowsOffer from '../../flows/OffFlowsOffer';
import { KEPT_BACK, listGapText, NOT_TYPED, unreadFieldsText } from '../../flows/flowsListClaims';
import GroupFlowMentions from './GroupFlowMentions';
import WithheldMark from '../../rules/builder/preview/WithheldMark';
import { useFlowsStoreIfMounted, type FlowsStore } from '../../../flows/flowsStore';
import { flowsMentioning, flowsThatMentioned } from '../../../flows/groupLookup';
import { readCoverage } from '../../../flows/readCoverage';
import { countUnreadFields } from '../../../flows/unreadFields';
import { timeAgo } from '../../../../shared/ruleUtils';
import { pluralize } from '../../../../shared/utils/plural';

/** What a flow can mention: a rename is a new name to look for. */
type MentionedGroup = { id: string; name: string };

/** A short state and the one press that moves on from it. */
const Prompt: React.FC<{
  word: string;
  action: string;
  onClick: () => void;
  note?: string;
}> = ({ word, action, onClick, note }) => (
  <div>
    <div className="flex items-center justify-between gap-3">
      <WithheldMark word={word} />
      <Button size="sm" variant="secondary" onClick={onClick}>
        {action}
      </Button>
    </div>
    {note && <p className="mt-1 text-xs text-neutral-500">{note}</p>}
  </div>
);

/** Why there are no reads to make: the Workflows tab is missing or signed out. */
const TabPrompt: React.FC<{ store: FlowsStore }> = ({ store }) =>
  store.tab.status === 'signed-out' ? (
    <Prompt word="Workflows session ended" action="Sign in" onClick={store.openWorkflows} />
  ) : (
    <Prompt word="No Workflows tab" action="Open Workflows" onClick={store.openWorkflows} />
  );

/** The matches, with whatever keeps them from being the whole answer. */
const Results: React.FC<{ store: FlowsStore; group: MentionedGroup }> = ({ store, group }) => {
  const { list, contents, savedMentions, readingAll, tab } = store;
  if (list.status !== 'ready') return null;
  const { catalog, refreshing } = list;
  const coverage = readCoverage(catalog, contents);
  const rows = flowsMentioning(catalog, contents, group);
  const earlier = flowsThatMentioned(catalog, contents, savedMentions, group);
  const unreadFields = unreadFieldsText(countUnreadFields(catalog, contents).flows);
  const busy = refreshing || readingAll !== null;
  const complete =
    catalog.complete &&
    !busy &&
    !list.refreshFailure &&
    coverage.read === coverage.total &&
    unreadFields === null;
  const onOnly = coverage.offUnread.length > 0;
  const matches = onOnly ? rows.filter(({ flow }) => flow.on).length : rows.length;
  const partialMiss =
    !busy && !complete && coverage.read > 0 && rows.length === 0 && earlier.rows.length === 0;
  const notRead = coverage.unread.length + coverage.offUnread.length + coverage.failed;
  const flowFailures = [...catalog.flows.keys()].flatMap((id) => {
    const state = contents.get(id);
    return state?.status === 'failed' ? [state.failure] : [];
  });
  const gapText = listGapText(catalog);
  const reload = () => void store.loadList();
  const readAll = () => void store.readAll();

  return (
    <div className="space-y-2">
      {list.refreshFailure && (
        <FlowsFailureAlert
          subject="The flows did not reload."
          failures={[list.refreshFailure]}
          tab={tab}
          onRetry={reload}
          onOpenWorkflows={store.openWorkflows}
        />
      )}
      {!readingAll && flowFailures.length > 0 && (
        <FlowsFailureAlert
          subject={`${coverage.failed} of ${pluralize(coverage.total, { one: 'flow', other: 'flows' })} did not load.`}
          failures={flowFailures}
          tab={tab}
          onRetry={readAll}
          onOpenWorkflows={store.openWorkflows}
        />
      )}
      {catalog.failedFolders.size > 0 && (
        <FlowsFailureAlert
          subject={`${pluralize(catalog.failedFolders.size, { one: 'folder', other: 'folders' })} did not load.`}
          failures={[...catalog.failedFolders.values()]}
          tab={tab}
          onRetry={reload}
          onOpenWorkflows={store.openWorkflows}
        />
      )}
      {gapText && <AlertMessage message={{ type: 'warning', text: gapText }} />}
      {!busy && coverage.unread.length > 0 && (
        <p className="text-sm text-neutral-600">
          {`${pluralize(notRead, { one: 'flow', other: 'flows' })} not read.`}
        </p>
      )}
      {!busy && unreadFields && <p className="text-sm text-neutral-600">{unreadFields}</p>}
      {complete && matches === 0 && (
        <p className="text-sm text-neutral-500">
          {onOnly
            ? 'No step in a flow that is on mentions this group by id or name.'
            : 'No flow step mentions this group by id or name.'}{' '}
          {KEPT_BACK} {NOT_TYPED}
        </p>
      )}
      {partialMiss && (
        <p className="text-sm text-neutral-500">
          {`No match in the ${pluralize(coverage.read, { one: 'flow', other: 'flows' })} read.`}{' '}
          {KEPT_BACK} {NOT_TYPED}
        </p>
      )}
      <GroupFlowMentions rows={rows} onOpenFlow={store.openFlow} />
      {earlier.oldestReadAt !== null && (
        <div>
          <p className="text-sm text-neutral-600">
            {`Saved matches from ${timeAgo(new Date(earlier.oldestReadAt).toISOString())}.`}
          </p>
          <GroupFlowMentions rows={earlier.rows} onOpenFlow={store.openFlow} />
        </div>
      )}
      {busy && (
        <LoadingSpinner
          size="sm"
          message={readingAll ? 'Reading flows…' : 'Listing flows…'}
          centered
        />
      )}
      {!readingAll &&
        coverage.unread.length > 0 &&
        (tab.status === 'ready' ? (
          <FlowsReadPrompt requests={coverage.unread.length + coverage.failed} onRead={readAll} />
        ) : (
          <TabPrompt store={store} />
        ))}
      {!busy && coverage.unread.length === 0 && <OffFlowsOffer count={coverage.offUnread.length} />}
    </div>
  );
};

/** What the card holds: results once anything was read, otherwise how to get them. */
const Body: React.FC<{ store: FlowsStore; group: MentionedGroup }> = ({ store, group }) => {
  const { list, contents, savedMentions, readingAll, tab } = store;

  if (list.status === 'ready') {
    const { total, read, failed } = readCoverage(list.catalog, contents);
    const { rows } = flowsThatMentioned(list.catalog, contents, savedMentions, group);
    if (readingAll || total === 0 || read + failed > 0 || rows.length > 0) {
      return <Results store={store} group={group} />;
    }
  }
  if (list.status === 'idle' && list.restoring) {
    return <LoadingSpinner size="sm" message="Loading saved flows…" centered />;
  }
  if (tab.status !== 'ready') return <TabPrompt store={store} />;

  const readAll = () => void store.readAll();
  switch (list.status) {
    case 'idle':
      // Nothing is listed yet, so the cost is a rate, not a count.
      return (
        <Prompt
          word="Not read"
          action="Read flows"
          onClick={readAll}
          note="1 request per flow that is on, plus folders."
        />
      );
    case 'loading':
      return <LoadingSpinner size="sm" message="Listing flows…" centered />;
    case 'failed':
      return (
        <FlowsFailureAlert
          subject="The flows did not load."
          failures={[list.failure]}
          tab={tab}
          onRetry={readAll}
          onOpenWorkflows={store.openWorkflows}
        />
      );
    case 'ready':
      return (
        <FlowsReadPrompt
          requests={readCoverage(list.catalog, contents).unread.length}
          onRead={readAll}
        />
      );
  }
};

/**
 * The Flows card. Absent without a provider, on an org with no known Workflows address, and,
 * unless the reader came looking or a list is in hand, without a Workflows tab.
 */
const GroupFlowsSection: React.FC<{ group: MentionedGroup }> = ({ group }) => {
  const store = useFlowsStoreIfMounted();
  if (!store || store.tab.status === 'unsupported') return null;
  if (store.tab.status === 'none' && !store.groupLookup && store.list.status !== 'ready') {
    return null;
  }
  return (
    <DetailSection title="Flows that mention this group">
      <Body store={store} group={group} />
    </DetailSection>
  );
};

export default GroupFlowsSection;
