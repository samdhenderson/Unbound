/**
 * @module sidepanel/components/flows/FlowDetailView
 * @description One flow's page: About, Called by for a helper, Calls, then Steps. The tab's
 * `PageHeader` states the rest from `flowIdentity`.
 *
 * @see docs/page-shell.md
 */
import React, { useMemo } from 'react';
import { getRelativeTime } from '../../../shared/utils/dateFormat';
import { workflowsFlowUrl } from '../../../shared/utils/oktaUrl';
import type { WorkflowsFlow } from '../../../shared/workflows/types';
import { folderPathOf } from '../../flows/folderPath';
import { useFlowsStore, type FlowsCatalog } from '../../flows/flowsStore';
import type { NumberedStep } from '../../flows/flowModel';
import { countSteps, numberSteps } from '../../flows/numberSteps';
import { holdsUnreadCall } from '../../flows/unreadFields';
import {
  DetailSection,
  EmptyState,
  Fact,
  FactList,
  OktaTabLink,
  Rung,
  Skeleton,
  TimestampFacts,
} from '../shared';
import FlowCallers from './FlowCallers';
import FlowChain from './FlowChain';
import FlowsFailureAlert from './FlowsFailureAlert';
import FlowsNotLoaded from './FlowsNotLoaded';
import FlowsReadFailure from './FlowsReadFailure';
import FlowsReadOffer from './FlowsReadOffer';
import FlowSteps from './FlowSteps';
import FolderPath from './FolderPath';
import { useFlowChainRead, type FlowChainRead } from './useFlowChainRead';

const About: React.FC<{ flow: WorkflowsFlow; catalog: FlowsCatalog }> = ({ flow, catalog }) => {
  const { tab } = useFlowsStore();
  const dates = [
    { label: 'Created', date: flow.createdAt },
    { label: 'Steps edited', date: flow.editedAt, recency: true },
  ];
  const hasDates = dates.some(({ date }) => getRelativeTime(date) !== null);
  return (
    <DetailSection
      title="About"
      actions={
        tab.status === 'ready' ? (
          <OktaTabLink
            href={workflowsFlowUrl(tab.origin, flow.externalId)}
            label="Open in Workflows"
          />
        ) : undefined
      }
    >
      {flow.description && <p className="mb-3 text-sm text-neutral-700">{flow.description}</p>}
      <div className={hasDates ? 'mb-3' : undefined}>
        <FactList>
          <Fact label="Folder">
            <FolderPath path={folderPathOf(catalog, flow.folderId)} />
          </Fact>
        </FactList>
      </div>
      <TimestampFacts facts={dates} />
    </DetailSection>
  );
};

interface PartProps {
  flowId: number;
  catalog: FlowsCatalog;
  chain: FlowChainRead;
  onOpenFlow: (flowId: number) => void;
}

/** What the flow calls. A flow that calls none has no card; a call not read is not none. */
const Calls: React.FC<PartProps> = ({ flowId, catalog, chain, onOpenFlow }) => {
  const { contents, readingAll } = useFlowsStore();
  const root = contents.get(flowId);
  if (root?.status !== 'read') return null;
  const calls = root.content.steps.some((step) =>
    step.fields.some((field) => field.value.kind === 'flow'),
  );
  const unreadCall = holdsUnreadCall(root);
  if (!calls && !unreadCall) return null;

  const { unread, failed, reading, readNow } = chain;
  const idle = !reading && readingAll === null;
  return (
    <FlowChain
      rootId={flowId}
      direction="calls"
      catalog={catalog}
      contents={contents}
      settled
      partial={unreadCall}
      onOpenFlow={onOpenFlow}
      notice={
        <>
          {unreadCall && (
            <p className="text-sm text-neutral-600">
              This flow holds a flow field the panel does not read, so this list is not settled.
            </p>
          )}
          {idle && failed.length > 0 && (
            <FlowsReadFailure
              subject={`${failed.length} ${failed.length === 1 ? 'flow' : 'flows'} did not load.`}
              requests={failed.length}
              failure={failed[0].failure}
              onRetry={() => readNow(failed.map((each) => each.flowId))}
            />
          )}
        </>
      }
      offer={
        idle &&
        unread.length > 0 && (
          <FlowsReadOffer
            label="Read the rest"
            requests={unread.length}
            onRead={() => readNow(unread)}
          />
        )
      }
    />
  );
};

/** "10 steps, plus 5 in branches". */
function stepsTitle(steps: NumberedStep[]): string {
  const { top, nested } = countSteps(steps);
  if (top === 0) return 'Steps';
  const own = `${top} ${top === 1 ? 'step' : 'steps'}`;
  return nested > 0 ? `${own}, plus ${nested} in branches` : own;
}

const Steps: React.FC<PartProps> = ({ flowId, catalog, chain, onOpenFlow }) => {
  const { contents, readingAll } = useFlowsStore();
  const state = contents.get(flowId);
  const readThis = () => chain.readNow([flowId]);
  const content = state?.status === 'read' ? state.content : null;
  const steps = useMemo(() => (content ? numberSteps(content) : []), [content]);

  let body: React.ReactNode;
  if (content) {
    body = (
      <FlowSteps
        steps={steps}
        ordered={content.order !== null}
        catalog={catalog}
        onOpenFlow={onOpenFlow}
      />
    );
  } else if (chain.reading || readingAll !== null) {
    body = <Skeleton variant="row" count={4} label="Loading steps..." />;
  } else if (state?.status === 'failed') {
    body = (
      <FlowsReadFailure
        subject="This flow's steps did not load."
        requests={1}
        failure={state.failure}
        onRetry={readThis}
      />
    );
  } else {
    body = <FlowsReadOffer label="Read steps" requests={1} onRead={readThis} />;
  }
  return <DetailSection title={stepsTitle(steps)}>{body}</DetailSection>;
};

const FlowPage: React.FC<{
  flow: WorkflowsFlow;
  catalog: FlowsCatalog;
  isActive: boolean;
  onOpenFlow: (flowId: number) => void;
}> = ({ flow, catalog, isActive, onOpenFlow }) => {
  const { tab, list, loadList, openWorkflows } = useFlowsStore();
  const chain = useFlowChainRead(flow.id, catalog, isActive);
  const part = { flowId: flow.id, catalog, chain, onOpenFlow };
  return (
    <Rung data-testid="flow-detail-view" strip={null}>
      {list.status === 'ready' && list.refreshFailure && (
        <FlowsFailureAlert
          subject="The flows did not reload."
          failures={[list.refreshFailure]}
          tab={tab}
          onRetry={() => void loadList()}
          onOpenWorkflows={openWorkflows}
        />
      )}
      <About flow={flow} catalog={catalog} />
      {flow.helper && <FlowCallers flowId={flow.id} catalog={catalog} onOpenFlow={onOpenFlow} />}
      <Calls {...part} />
      <Steps {...part} />
    </Rung>
  );
};

/** Props for {@link FlowDetailView}. */
export interface FlowDetailViewProps {
  /** The flow's number id. */
  flowId: number;
  onOpenFlow: (flowId: number) => void;
  /** `false` while the tab is hidden: no read starts. */
  isActive?: boolean;
  /** Whether the panel knows which org it is on. */
  hasOrg?: boolean;
}

const FlowDetailView: React.FC<FlowDetailViewProps> = ({
  flowId,
  onOpenFlow,
  isActive = true,
  hasOrg = true,
}) => {
  const { tab, list, loadList, openWorkflows } = useFlowsStore();
  if (list.status !== 'ready') {
    return (
      <FlowsNotLoaded
        list={list}
        tab={tab}
        hasOrg={hasOrg}
        onLoad={() => void loadList()}
        onOpenWorkflows={openWorkflows}
      />
    );
  }
  const flow = list.catalog.flows.get(flowId);
  if (!flow) return <EmptyState icon="list" title="This flow is in no folder that loaded" />;
  return (
    <FlowPage
      key={flowId}
      flow={flow}
      catalog={list.catalog}
      isActive={isActive}
      onOpenFlow={onOpenFlow}
    />
  );
};

export default FlowDetailView;
