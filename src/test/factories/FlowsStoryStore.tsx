/**
 * @module test/factories/FlowsStoryStore
 * @description A small working flows store for tests and stories.
 */
import React, { useMemo, useState } from 'react';
import {
  FlowsStoreContext,
  type FlowContentState,
  type FlowsCatalog,
  type FlowsStore,
} from '../../sidepanel/flows/flowsStore';

export interface FlowsStoryStoreProps {
  catalog: FlowsCatalog;
  /** Steps already read. */
  contents?: ReadonlyMap<number, FlowContentState>;
  /** What a read returns; a flow missing here never lands, as when a read is stopped. */
  answers?: ReadonlyMap<number, FlowContentState>;
  overrides?: Partial<FlowsStore>;
  /** Told which flows each read asked for. */
  onRead?: (flowIds: readonly number[]) => void;
  children: React.ReactNode;
}

/** Holds contents and lands reads the way the provider does: one at a time, then settles. */
export const FlowsStoryStore: React.FC<FlowsStoryStoreProps> = ({
  catalog,
  contents: initial = new Map(),
  answers = new Map(),
  overrides,
  onRead,
  children,
}) => {
  const [contents, setContents] = useState(initial);
  const store = useMemo<FlowsStore>(() => {
    const readFlows = async (flowIds: readonly number[]) => {
      onRead?.(flowIds);
      for (const id of flowIds) {
        await Promise.resolve();
        const answer = answers.get(id);
        if (answer) setContents((was) => new Map(was).set(id, answer));
      }
    };
    return {
      tab: { status: 'ready', tabId: 1, origin: 'https://example.workflows.okta.com' },
      list: { status: 'ready', catalog, refreshing: false },
      contents,
      savedMentions: new Map(),
      clearSaved: async () => true,
      readingAll: null,
      groupLookup: false,
      startGroupLookup: () => undefined,
      openWorkflows: () => undefined,
      loadList: async () => undefined,
      readFlows,
      readAll: ({ includeOff } = { includeOff: false }) =>
        readFlows(
          [...catalog.flows.values()].filter(({ on }) => on || includeOff).map(({ id }) => id),
        ),
      requestedFlowId: null,
      openFlow: () => undefined,
      clearRequestedFlow: () => undefined,
      ...overrides,
    };
  }, [answers, catalog, contents, onRead, overrides]);
  return <FlowsStoreContext.Provider value={store}>{children}</FlowsStoreContext.Provider>;
};
