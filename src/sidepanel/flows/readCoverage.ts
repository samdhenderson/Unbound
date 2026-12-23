/**
 * @module sidepanel/flows/readCoverage
 * @description How many of the listed flows have had their steps read. A flow that is off is
 * outside the count until something reads it.
 */
import type { FlowContentState, FlowsCatalog } from './flowsStore';

export interface ReadCoverage {
  /** Flows that are on, and any that are off but were read or failed. */
  total: number;
  read: number;
  failed: number;
  /** Flows that are on, neither read nor failed. */
  unread: number[];
  /** Flows that are off, neither read nor failed. */
  offUnread: number[];
}

/** Counts listed flows only, so a flow that left the list is not in any figure. */
export function readCoverage(
  catalog: FlowsCatalog,
  contents: ReadonlyMap<number, FlowContentState>,
): ReadCoverage {
  const coverage: ReadCoverage = { total: 0, read: 0, failed: 0, unread: [], offUnread: [] };
  for (const [id, { on }] of catalog.flows) {
    const status = contents.get(id)?.status;
    if (status === 'read') coverage.read += 1;
    else if (status === 'failed') coverage.failed += 1;
    else (on ? coverage.unread : coverage.offUnread).push(id);
  }
  coverage.total = coverage.read + coverage.failed + coverage.unread.length;
  return coverage;
}
