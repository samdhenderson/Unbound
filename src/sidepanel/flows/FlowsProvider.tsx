/**
 * @module sidepanel/flows/FlowsProvider
 * @description The panel's one owner of Workflows reads, mounted once in the shell above every
 * tab. It reads nothing until a surface asks.
 *
 * @see docs/state-management.md
 */
import React, {
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { workflowsOriginFor } from '../../shared/utils/oktaUrl';
import { flowsKeeper } from './flowsKeeper';
import { FlowsSession } from './flowsSession';
import { FlowsStoreContext, type FlowsStore, type WorkflowsReader } from './flowsStore';
import { onFlowsCleared } from './stepsCache';
import { useWorkflowsReader } from './useWorkflowsReader';
import { useWorkflowsTab } from './useWorkflowsTab';

export interface FlowsProviderProps {
  oktaOrigin: string | null;
  /** The main Okta tab. Workflows reads never go through it. */
  targetTabId: number | null;
  /** Bring the Flows section on screen. */
  onShowFlows: () => void;
  children: ReactNode;
}

/** The admin and plain hosts of one org share a Workflows address, so they are one org here. */
const orgKeyOf = (oktaOrigin: string | null): string | null =>
  oktaOrigin === null ? null : (workflowsOriginFor(oktaOrigin) ?? oktaOrigin);

/**
 * One session per org. `null` is a connection still settling or lost, not another org, so it
 * keeps what was read: a closed Okta tab must not cost a long read.
 */
function useFlowsSession(orgKey: string | null): FlowsSession {
  const [held, setHeld] = useState(() => ({ orgKey, session: new FlowsSession() }));
  if (orgKey === null || held.orgKey === orgKey) return held.session;
  const session = held.orgKey === null ? held.session : new FlowsSession();
  setHeld({ orgKey, session });
  return session;
}

export const FlowsProvider: React.FC<FlowsProviderProps> = ({
  oktaOrigin,
  onShowFlows,
  children,
}) => {
  const orgKey = orgKeyOf(oktaOrigin);
  const session = useFlowsSession(orgKey);
  const state = useSyncExternalStore(session.subscribe, session.getState);

  const { tab, open, wake, visit, markSignedOut, markSignedIn } = useWorkflowsTab(oktaOrigin);
  const tabId = 'tabId' in tab ? tab.tabId : null;
  const tabReader = useWorkflowsReader(tabId);
  const reader = useMemo<WorkflowsReader>(
    () => ({
      read: async (read, options) => {
        await wake();
        return tabReader.read(read, options);
      },
      readMany: async (name, reads, onSettled, signal) => {
        await wake();
        return tabReader.readMany(name, reads, onSettled, signal);
      },
    }),
    [tabReader, wake],
  );

  // Before the first paint, so a kept list is not preceded by an offer to load one.
  useLayoutEffect(() => {
    if (orgKey !== null && oktaOrigin !== null) session.keepWith(flowsKeeper(orgKey, oktaOrigin));
  }, [session, orgKey, oktaOrigin]);
  useLayoutEffect(() => onFlowsCleared(session.clearedElsewhere), [session]);

  // Layout effects, so a child's own effect that asks for a read finds the tab in place.
  useLayoutEffect(() => {
    session.connect(
      tabId === null
        ? null
        : { tabId, reader, visit, onSignedOut: markSignedOut, onAnswered: markSignedIn },
    );
  }, [session, tabId, reader, visit, markSignedOut, markSignedIn]);
  // Its own effect: a new reader for the same tab must not end a run.
  useLayoutEffect(() => () => session.connect(null), [session]);

  const openFlow = useCallback(
    (flowId: number) => {
      session.requestFlow(flowId);
      onShowFlows();
    },
    [session, onShowFlows],
  );

  const store = useMemo(
    (): FlowsStore => ({
      ...state,
      tab,
      openWorkflows: open,
      startGroupLookup: session.startGroupLookup,
      loadList: session.loadList,
      readFlows: session.readFlows,
      readAll: session.readAll,
      clearSaved: session.clearSaved,
      openFlow,
      clearRequestedFlow: session.clearRequestedFlow,
    }),
    [state, tab, open, session, openFlow],
  );

  return <FlowsStoreContext.Provider value={store}>{children}</FlowsStoreContext.Provider>;
};
