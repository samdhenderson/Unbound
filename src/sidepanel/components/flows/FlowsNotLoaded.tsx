/**
 * @module sidepanel/components/flows/FlowsNotLoaded
 * @description The Flows section before it has a list: loading, not loaded, failed, or without
 * a Workflows tab it can read through. Each says which it is and offers the one next step.
 *
 * @see docs/ux-guidelines.md
 */
import React from 'react';
import { EmptyState, Skeleton } from '../shared';
import type { FlowsListState, WorkflowsTabState } from '../../flows/flowsStore';
import FlowsFailureAlert from './FlowsFailureAlert';
import { workflowsTabAction } from './workflowsTabAction';

/** Props for {@link FlowsNotLoaded}. */
export interface FlowsNotLoadedProps {
  list: Exclude<FlowsListState, { status: 'ready' }>;
  tab: WorkflowsTabState;
  /** Whether the panel knows which org it is on. Without one, no Workflows tab can be named. */
  hasOrg: boolean;
  onLoad: () => void;
  onOpenWorkflows: () => void;
}

const TAB_TITLE = {
  none: 'No Workflows tab in this window',
  'signed-out': 'Your Workflows session ended',
} as const;

/** What stands in the list's place until there is one. */
const FlowsNotLoaded: React.FC<FlowsNotLoadedProps> = ({
  list,
  tab,
  hasOrg,
  onLoad,
  onOpenWorkflows,
}) => {
  if (list.status === 'loading' || (list.status === 'idle' && list.restoring)) {
    return <Skeleton variant="row" size="lg" count={6} label="Loading flows..." />;
  }
  // The panel top already says there is no Okta tab, so nothing is claimed about the org here.
  if (!hasOrg) return <EmptyState icon="list" title="No Flows Loaded" />;
  if (tab.status === 'unsupported') {
    return (
      <EmptyState
        icon="list"
        title="Flows are not read for this org"
        description="The panel reads Workflows only for orgs on okta.com."
      />
    );
  }
  if (tab.status !== 'ready') {
    const action = workflowsTabAction(tab, onOpenWorkflows);
    return (
      <EmptyState
        icon="list"
        title={TAB_TITLE[tab.status]}
        actions={action ? [{ ...action, variant: 'primary' }] : undefined}
      />
    );
  }
  if (list.status === 'failed') {
    return (
      <>
        <FlowsFailureAlert
          subject="The flows did not load."
          failures={[list.failure]}
          tab={tab}
          onRetry={onLoad}
          onOpenWorkflows={onOpenWorkflows}
        />
        <EmptyState icon="list" title="No Flows Loaded" />
      </>
    );
  }
  return (
    <EmptyState
      icon="list"
      title="No Flows Loaded"
      actions={[{ label: 'Load Flows', onClick: onLoad, variant: 'primary' }]}
    />
  );
};

export default FlowsNotLoaded;
