/**
 * @module sidepanel/flows/readCoverage
 * @description How many of the listed flows have had their steps read.
 */
import type { FlowContentState, FlowsCatalog } from './flowsStore';

export interface ReadCoverage {
  total: number;
  read: number;
  failed: number;
  /** Listed flows neither read nor failed. */
  unread: number[];
}

/** Counts listed flows only, so a flow that left the list is not in any figure. */
export function readCoverage(
  catalog: FlowsCatalog,
  contents: ReadonlyMap<number, FlowContentState>,
): ReadCoverage {
  const coverage: ReadCoverage = { total: catalog.flows.size, read: 0, failed: 0, unread: [] };
  for (const id of catalog.flows.keys()) {
    const status = contents.get(id)?.status;
    if (status === 'read') coverage.read += 1;
    else if (status === 'failed') coverage.failed += 1;
    else coverage.unread.push(id);
  }
  return coverage;
}
