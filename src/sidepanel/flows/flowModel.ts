/**
 * @module sidepanel/flows/flowModel
 * @description The shapes the Flows screens render, worked out by the pure functions beside this
 * file. No React and no reads here.
 */
import type { FlowBranchName, FlowStep, WorkflowsFlow } from '../../shared/workflows/types';

/** Text cut to what surrounds a match. `hit` is empty where nothing in it matched. */
export interface FlowMatchText {
  before: string;
  hit: string;
  after: string;
}

/** A value from another step, beside a match. */
export interface FlowMatchPassed {
  kind: 'passed';
  /** Its step's place, or `null` when the order is unknown. */
  place: string | null;
  name?: string;
  path?: string;
}

/** One side of a row or a condition: typed text, a passed value, or the panel's words. */
export type FlowMatchSide = FlowMatchText | FlowMatchPassed | string;

/** Where a search matched inside a flow, and what it matched there. */
export interface FlowMatchPlace {
  /** The step's place, `5.B.II`, or `null` when its order is unknown or its steps are not read. */
  place: string | null;
  step: string;
  /** What matched: the card's name, its connection's, or a field's typed name or value. */
  part: 'card' | 'connection' | 'name' | 'value';
  /** The field's label, for a match in a field. */
  field: string | null;
  /** The matched text, for a match in a field. */
  text: FlowMatchText | null;
  /** The whole of what the match is part of: a Lookup's row, or a condition. */
  within?:
    | { kind: 'lookup'; when: FlowMatchSide; returns: FlowMatchSide }
    | { kind: 'condition'; left: FlowMatchSide; word: string; right: FlowMatchSide | null };
  /** How a step mentions a group, where a group is what was looked for. */
  by?: 'id' | 'name';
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
  /** Places in the calling flow, `5.B.II`, or `null` when its order is unknown. */
  stepNumbers: string[] | null;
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

/** A step with the number it is shown under. Both names are `null` when its order is unknown. */
export interface NumberedStep {
  /** Its own mark at its level: 1, then A, then I, then i, and A again below that. */
  number: string | null;
  /** Every mark down to it, `5.B.II`. */
  place: string | null;
  step: FlowStep;
  branches: {
    when: FlowBranchName;
    /** The key of the card's field that decides this branch. */
    test?: string;
    steps: NumberedStep[];
    unordered?: true;
  }[];
}
