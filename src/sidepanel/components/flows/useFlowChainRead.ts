/**
 * @module sidepanel/components/flows/useFlowChainRead
 * @description Reads an opened flow, then the flows it calls, one level at a time, up to
 * {@link CHAIN_CEILING} flows. Past that, and after a stopped read, only a press reads more.
 *
 * @remarks
 * - A flow already read, failed or on its way is never asked for again here.
 * - A batch that settles with a flow missing was stopped, so nothing more starts by itself.
 *
 * @see docs/state-management.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFlowsStore, type FlowContentState, type FlowsCatalog } from '../../flows/flowsStore';
import { reachableUnread } from '../../flows/chain';
import type { ReadFailure } from '../../../shared/readFailure';

/** Flows one opening reads by itself, the opened one included. */
export const CHAIN_CEILING = 25;

/** Reads on their way, shared by every mounted page: two chains often meet in one helper. */
const inFlight = new Map<string, Promise<void>>();

/** The flows of this chain already asked for: how many, and which failed. */
function settledInChain(rootId: number, contents: ReadonlyMap<number, FlowContentState>) {
  const reached = new Set([rootId]);
  const failed: { flowId: number; failure: ReadFailure }[] = [];
  let count = 0;
  // A set visits what is added while it is walked, which makes this breadth-first.
  for (const flowId of reached) {
    const state = contents.get(flowId);
    if (!state) continue;
    count += 1;
    if (state.status === 'failed') {
      failed.push({ flowId, failure: state.failure });
      continue;
    }
    for (const step of state.content.steps) {
      for (const { value } of step.fields) if (value.kind === 'flow') reached.add(value.flowId);
    }
  }
  return { count, failed };
}

export interface FlowChainRead {
  /** Flows in the chain known of and not read. */
  unread: number[];
  failed: { flowId: number; failure: ReadFailure }[];
  /** A read is going, or about to start by itself. */
  reading: boolean;
  /** Read these now. Only ever from a press. */
  readNow: (flowIds: readonly number[]) => void;
}

export function useFlowChainRead(
  rootId: number,
  catalog: FlowsCatalog,
  isActive: boolean,
): FlowChainRead {
  const { tab, contents, list, readingAll, readFlows } = useFlowsStore();
  const origin = tab.status === 'ready' ? tab.origin : null;
  // A refresh starts the page's reading over.
  const run = `${rootId}:${catalog.readAt}`;
  const busy = useRef<string | null>(null);
  const [settled, setSettled] = useState<{ run: string; flowIds: number[] } | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);

  const { count, failed } = useMemo(() => settledInChain(rootId, contents), [rootId, contents]);
  const unread = useMemo(
    () =>
      contents.has(rootId)
        ? reachableUnread({ rootId, catalog, contents }).filter((id) => !contents.has(id))
        : [rootId],
    [rootId, catalog, contents],
  );

  const stopped = settled?.run === run && settled.flowIds.some((id) => !contents.has(id));
  const refreshing = list.status === 'ready' && list.refreshing;
  const mayRead = isActive && origin !== null && readingAll === null && !refreshing && !stopped;
  const next = useMemo(
    () => (mayRead ? unread.slice(0, Math.max(0, CHAIN_CEILING - count)) : []),
    // `settled` moves when a batch ends, which is when the next level may start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mayRead, unread, count, settled],
  );

  const read = useCallback(
    (flowIds: readonly number[]) => {
      if (origin === null || flowIds.length === 0 || busy.current === run) return;
      busy.current = run;
      const keyOf = (id: number) => `${origin}:${id}`;
      const waits = new Set<Promise<void>>();
      const fresh = flowIds.filter((id) => {
        const going = inFlight.get(keyOf(id));
        if (going) waits.add(going);
        return !going;
      });
      if (fresh.length > 0) {
        // A rejected read leaves its flows out of `contents`, which reads as stopped.
        const going = readFlows(fresh)
          .catch(() => undefined)
          .finally(() => fresh.forEach((id) => inFlight.delete(keyOf(id))));
        fresh.forEach((id) => inFlight.set(keyOf(id), going));
        waits.add(going);
      }
      void Promise.all(waits).then(() => {
        if (busy.current === run) busy.current = null;
        setPressed(null);
        setSettled({ run, flowIds: [...flowIds] });
      });
    },
    [origin, readFlows, run],
  );

  useEffect(() => {
    read(next);
  }, [next, read]);

  const readNow = useCallback(
    (flowIds: readonly number[]) => {
      if (busy.current === run || flowIds.length === 0) return;
      setPressed(run);
      read(flowIds);
    },
    [read, run],
  );

  return { unread, failed, reading: next.length > 0 || pressed === run, readNow };
}
