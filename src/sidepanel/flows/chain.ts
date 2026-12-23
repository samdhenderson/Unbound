/**
 * @module sidepanel/flows/chain
 * @description What a flow calls, all the way down, or what calls it, all the way up.
 */
import type { FlowContent } from '../../shared/workflows/types';
import { catalogIndexOf } from './catalogIndex';
import type { Chain, ChainDirection, ChainRow } from './flowModel';
import type { FlowContentState, FlowsCatalog } from './flowsStore';
import { memoByIdentity } from './memoByIdentity';
import { flattenSteps, numberSteps } from './numberSteps';
import { holdsUnreadCall } from './unreadFields';

type Contents = ReadonlyMap<number, FlowContentState>;

interface ChainScope {
  rootId: number;
  catalog: FlowsCatalog;
  contents: Contents;
}

/** Levels that show in place. Past this, a row leads on to that flow's own page. */
const MAX_LEVELS = 5;

interface Link {
  flowId: number;
  /** Step numbers in the calling flow, or `null` when its order is unknown. */
  stepNumbers: number[] | null;
}

const NO_LINKS: readonly Link[] = [];

const callsIn = memoByIdentity((content: FlowContent): readonly Link[] => {
  const steps = new Map<number, Set<number | null>>();
  for (const { number, step } of flattenSteps(numberSteps(content))) {
    for (const { value } of step.fields) {
      if (value.kind !== 'flow') continue;
      const numbers = steps.get(value.flowId) ?? new Set();
      steps.set(value.flowId, numbers.add(number));
    }
  }
  return [...steps].map(([flowId, numbers]) => {
    const known = [...numbers].filter((number) => number !== null);
    return { flowId, stepNumbers: known.length === numbers.size ? known : null };
  });
});

const callersIn = memoByIdentity((contents: Contents): ReadonlyMap<number, Link[]> => {
  const callers = new Map<number, Link[]>();
  for (const [callerId, state] of contents) {
    if (state.status !== 'read') continue;
    for (const { flowId, stepNumbers } of callsIn(state.content)) {
      const link = { flowId: callerId, stepNumbers };
      const known = callers.get(flowId);
      if (known) known.push(link);
      else callers.set(flowId, [link]);
    }
  }
  return callers;
});

/** Calls in step order. */
function callsOf(contents: Contents, flowId: number): readonly Link[] {
  const state = contents.get(flowId);
  return state?.status === 'read' ? callsIn(state.content) : NO_LINKS;
}

/** Every flow reached from the root, nearest first, the root left out. */
function reach(rootId: number, linksOf: (flowId: number) => readonly Link[]): Set<number> {
  const seen = new Set([rootId]);
  // A Set visits what is added while it is walked, so this is a breadth-first queue.
  for (const at of seen) for (const { flowId } of linksOf(at)) seen.add(flowId);
  seen.delete(rootId);
  return seen;
}

/** Only with every flow and every call read, and none missing from the list, are all callers known. */
function callersKnown(catalog: FlowsCatalog, contents: Contents): boolean {
  if (!catalog.complete) return false;
  for (const id of catalog.flows.keys()) {
    const state = contents.get(id);
    if (state?.status !== 'read' || holdsUnreadCall(state)) return false;
  }
  return true;
}

/** Lay the open part out in reading order, so a repeat is only ever further up. */
export function layOutChain({
  rootId,
  direction,
  catalog,
  contents,
  open,
}: ChainScope & { direction: ChainDirection; open: ReadonlySet<string> }): Chain {
  const { byId, position } = catalogIndexOf(catalog);
  const calls = direction === 'calls';
  const allCallers = calls || callersKnown(catalog, contents);
  const isRead = (flowId: number) => contents.get(flowId)?.status === 'read';
  const nextKnown = (flowId: number) =>
    isRead(flowId) && allCallers && !(calls && holdsUnreadCall(contents.get(flowId)));
  const linksOf = (flowId: number) =>
    calls ? callsOf(contents, flowId) : (callersIn(contents).get(flowId) ?? NO_LINKS);

  const inFolderOrder = (links: readonly Link[]) => {
    const at = ({ flowId }: Link) => position.get(flowId) ?? Number.MAX_SAFE_INTEGER;
    return [...links].sort((a, b) => at(a) - at(b) || a.flowId - b.flowId);
  };

  const opened = new Set<number>();
  const level = (flowId: number, path: string, above: number[]): ChainRow[] =>
    (calls ? linksOf(flowId) : inFolderOrder(linksOf(flowId))).map((link) => {
      const row = byId.get(link.flowId)?.row;
      const next = linksOf(link.flowId).length;
      const at = `${path}/${link.flowId}`;
      const line: Omit<ChainRow, 'kind'> = {
        path: at,
        flowId: link.flowId,
        flow: row?.flow ?? null,
        folderPath: row?.folderPath ?? null,
        stepNumbers: link.stepNumbers,
        nextCount: nextKnown(link.flowId) ? next : null,
        rows: [],
      };
      if (above.includes(link.flowId)) return { ...line, kind: 'loop' };
      if (!isRead(link.flowId)) {
        const failed = contents.get(link.flowId)?.status === 'failed';
        return { ...line, kind: failed ? 'failed' : 'unread' };
      }
      if (next === 0) return { ...line, kind: 'leaf' };
      if (opened.has(link.flowId)) return { ...line, kind: 'repeat' };
      if (above.length >= MAX_LEVELS) return { ...line, kind: 'deep' };
      if (!open.has(at)) return { ...line, kind: 'closed' };
      opened.add(link.flowId);
      return { ...line, kind: 'open', rows: level(link.flowId, at, [...above, link.flowId]) };
    });

  const reached = reach(rootId, linksOf);
  const settled = calls ? [rootId, ...reached].every(nextKnown) : allCallers;
  return { rows: level(rootId, String(rootId), [rootId]), total: settled ? reached.size : null };
}

/**
 * Flows to read to finish the root's Calls, the root included, nearest first. Leaves out a failed
 * flow, which waits for a retry, and an id no folder listed.
 */
export function reachableUnread({ rootId, catalog, contents }: ChainScope): number[] {
  return [rootId, ...reach(rootId, (flowId) => callsOf(contents, flowId))].filter(
    (flowId) => catalog.flows.has(flowId) && !contents.has(flowId),
  );
}
