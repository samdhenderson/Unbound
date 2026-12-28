/**
 * @module sidepanel/flows/flowModel
 * @description The shapes the Flows screens render, worked out by the pure functions beside this
 * file. No React and no reads here.
 */
import type { FlowBranchName, FlowStep, WorkflowsFlow } from '../../shared/workflows/types';

/** Where a search matched. Names a step and field, never the text around the match. */
export interface FlowMatchPlace {
  step: string;
  field: string | null;
}

export interface FlowListRow {
  flow: WorkflowsFlow;
  /** Folder names, root first. `null` when a parent folder did not load. */
  folderPath: string[] | null;
  /** Card names, A to Z, each once. A helper's own start card is left out. */
  uses: string[];
  /** Set when the search matched inside the flow rather than its name, folder or description. */
  places: FlowMatchPlace[];
}

export type FlowSort = 'name' | 'edited';

/** How the list is laid out: by folder, or as one run of flows. */
export type FlowsLayout = 'folders' | 'all';

export type FlowType = 'standard' | 'helper' | 'connector';

/** The one type a flow is filtered and badged by. A connector's helper is a helper. */
export function flowTypeOf({ helper, connectorType }: WorkflowsFlow): FlowType {
  if (helper) return 'helper';
  return connectorType === null ? 'standard' : 'connector';
}

export interface FlowFilters {
  status: 'all' | 'on' | 'off';
  type: 'all' | FlowType;
  /** A flow passes when it uses any of these. Empty passes every flow. */
  apps: readonly string[];
  /** The folder a flow is in, at any depth. */
  folderId: number | null;
}

export const NO_FILTERS: FlowFilters = { status: 'all', type: 'all', apps: [], folderId: null };

/** Rows that share a folder. */
export interface FlowGroup {
  folderId: number;
  name: string;
  /** Folder names, root first. `null` when a parent folder did not load. */
  path: string[] | null;
  inProject: boolean;
  rows: FlowListRow[];
}

export type ChainDirection = 'calls' | 'callers';

/** One line of the outline. Laid out in reading order, so a repeat is always further up. */
export interface ChainRow {
  /** Unique within the outline: the flow ids from the root down, root included, joined by `/`. */
  path: string;
  flowId: number;
  /** `null` for a flow id no folder listed. */
  flow: WorkflowsFlow | null;
  folderPath: string[] | null;
  /** Step numbers in the calling flow, or `null` when its order is unknown. */
  stepNumbers: number[] | null;
  /**
   * How many flows it leads to next. `null` when its steps or one of its calls are not read, and
   * among callers until every flow is read.
   */
  nextCount: number | null;
  kind: 'leaf' | 'closed' | 'open' | 'loop' | 'repeat' | 'deep' | 'unread' | 'failed';
  rows: ChainRow[];
}

export interface Chain {
  rows: ChainRow[];
  /**
   * Distinct flows in the whole chain, root left out. `null` until every one of them is read, and
   * for callers until every flow is.
   */
  total: number | null;
}

/** A step with the number it is shown under. */
export interface NumberedStep {
  number: number | null;
  step: FlowStep;
  branches: { when: FlowBranchName; steps: NumberedStep[]; unordered?: true }[];
}
