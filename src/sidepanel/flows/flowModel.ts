/**
 * @module sidepanel/flows/flowModel
 * @description The shapes the Flows screens render, worked out by the pure functions beside this
 * file. No React and no reads here.
 */
import type { FlowStep, WorkflowsFlow } from '../../shared/workflows/types';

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

export type FlowSort = 'folder' | 'name' | 'edited';

export interface FlowFilters {
  status: 'all' | 'on' | 'off';
  helpersOnly: boolean;
  app: string | null;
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
  branches: { when: 'Then' | 'Else'; steps: NumberedStep[] }[];
}
