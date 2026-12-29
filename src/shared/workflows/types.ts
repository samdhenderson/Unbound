/**
 * @module shared/workflows/types
 * @description The Okta Workflows records the panel works with, and the reads that produce them.
 * Everything here is already validated and trimmed in the content script.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */

/** The only nine reads allowed against a Workflows tab. Each is one `GET`. */
export type WorkflowsRead =
  | { kind: 'org' }
  /** Top-level folders when `path` is omitted; otherwise the children at that dotted id path. */
  | { kind: 'folders'; orgId: number; path?: string }
  /** Integration Builder projects, which hold custom connectors. No folder lists them. */
  | { kind: 'projects' }
  /** What sits directly inside a project: its shared folder, connectors and actions. */
  | { kind: 'projectParts'; projectId: number }
  | { kind: 'flows'; folderId: number }
  | { kind: 'flow'; flowId: number }
  | { kind: 'flowIds' }
  | { kind: 'flowCounts' }
  | { kind: 'connections'; orgId: number };

export type WorkflowsReadKind = WorkflowsRead['kind'];

/** A folder, or a connector project or part of one, which Workflows stores alike. */
export interface WorkflowsFolder {
  id: number;
  externalId: string;
  name: string;
  /** Number ids of the parents, root first. Empty at the top. */
  parentPath: number[];
  /** `null` when Workflows did not say, so the folder has to be asked. */
  hasSubfolders: boolean | null;
  /** A connector project, from either builder, or something inside one. */
  inProject: boolean;
}

/** One flow as its folder lists it, before its steps are read. */
export interface WorkflowsFlow {
  id: number;
  externalId: string;
  name: string;
  description: string | null;
  on: boolean;
  /** Marked in the list as callable by other flows. */
  helper: boolean;
  /** A custom connector flow's type as the console names it, `Action`. `null` for any other. */
  connectorType: string | null;
  folderId: number;
  /** The cards the list names. Not in running order. `app` is null for a built-in card. */
  cards: { app: string | null; name: string }[];
  createdAt: string | null;
  /** Moves when a step changes, which is what a refresh compares. Not moved by a rename. */
  editedAt: string | null;
}

export interface WorkflowsConnection {
  id: number;
  name: string;
  app: string | null;
}

/** The {@link FlowMappedValue.output} of a card's error, which it hands to its If error branch. */
export const ERROR_OUTPUT = 'error';

/** A value one step hands to another while the flow runs. */
export interface FlowMappedValue {
  kind: 'mapped';
  /** The {@link FlowStep.key} it comes from. */
  fromStep: string;
  /** The {@link FlowReturn.key} it is. Absent when a field takes more than one. */
  output?: string;
  name?: string;
  /** Where in that value it sits, `profile.email`, when a step uses only part of it. */
  path?: string;
}

/** One test of a table filter. `join` ties it to the test before it. */
export interface FlowFilterTest {
  left: FlowFieldValue;
  word: string;
  right: FlowFieldValue;
  join: string | null;
}

/** What one field of a step holds. A shape we have not tested is `unrecognised`, never blank. */
export type FlowFieldValue =
  /** `choice` is the console's words for a value picked from a menu. */
  | { kind: 'text'; text: string; choice?: string }
  /** A list, or a set of pairs: every name and value in it, at any depth, in no stated layout. */
  | { kind: 'texts'; texts: string[] }
  | FlowMappedValue
  /** Filled from the item in hand while the card works through a list, or from part of it. */
  | { kind: 'item'; path?: string }
  /** Typed text with values set into it. */
  | { kind: 'slots'; parts: FlowFieldValue[] }
  /** `right` is `null` for a comparison that takes none, such as "is empty". */
  | { kind: 'condition'; left: FlowFieldValue; word: string; right: FlowFieldValue | null }
  | { kind: 'filter'; tests: FlowFilterTest[] }
  /** Typed where secrets go. The text was left in the Workflows page. */
  | { kind: 'withheld' }
  | { kind: 'flow'; flowId: number }
  | { kind: 'table' }
  | { kind: 'blank' }
  /** `flowReference` marks a field that names a flow to call, so callers are not all known. */
  | { kind: 'unrecognised'; flowReference?: true };

export interface FlowField {
  key: string;
  label: string;
  /** Text typed as the field's name, searched like any other. A Lookup's is what a row matches. */
  rowName?: string;
  value: FlowFieldValue;
}

/** A value a step hands on. */
export interface FlowReturn {
  /** Unique within its step. */
  key: string;
  name: string;
  /** Whether a later step uses it. */
  used: boolean;
}

/**
 * How a card's fields read when they are more than a list of names and values. `takes` is a card
 * that starts a flow, whose returns are what the flow is given. `request` is one that sends a
 * request, whose typed contents are `withheld`.
 */
export const FLOW_STEP_LAYOUTS = ['lookup', 'object', 'request', 'takes'] as const;

export interface FlowStep {
  /** Unique within its flow. */
  key: string;
  name: string;
  app: string | null;
  connectionId: number | null;
  fields: FlowField[];
  returns: FlowReturn[];
  layout?: (typeof FLOW_STEP_LAYOUTS)[number];
}

/** The panel's word for one of a card's branches, or for a flow kept inside it. */
export const FLOW_BRANCH_NAMES = [
  'Then',
  'Else',
  'If',
  'Else if',
  'Try',
  'If error',
  'Each item',
  'Inside',
] as const;

export type FlowBranchName = (typeof FLOW_BRANCH_NAMES)[number];

export interface FlowBranch {
  when: FlowBranchName;
  /** The {@link FlowField.key} of the card's field that decides this branch. */
  test?: string;
  steps: FlowStepNode[];
  /** Set when these steps are all of the branch's, in no known order. */
  unordered?: true;
}

/** A step in running order, with its branches when it has any. */
export interface FlowStepNode {
  stepKey: string;
  branches: FlowBranch[];
}

/** One flow's current steps. Held in memory only: a field can hold a secret. */
export interface FlowContent {
  flowId: number;
  /** Where the flow is kept. Absent when Workflows did not say in a shape the panel knows. */
  folder?: { id: number; name: string | null; parentPath: number[] };
  /** Notes, joins and spacers are left out. A step inside another card follows that card. */
  steps: FlowStep[];
  /**
   * Running order, holding every step exactly once, or `null` when the order of the flow's own
   * steps could not be established. A `null` order shows no numbers and says nothing about sequence.
   */
  order: FlowStepNode[] | null;
  /** With no known order, the same steps as listed, each inner flow still under its card. */
  unordered?: FlowStepNode[];
}

export interface WorkflowsReadResults {
  /** `connectorProjects` are the older Connector Builder's, or `null` when they were not readable. */
  org: { orgId: number; connectorProjects: WorkflowsFolder[] | null };
  folders: WorkflowsFolder[];
  projects: WorkflowsFolder[];
  projectParts: WorkflowsFolder[];
  flows: WorkflowsFlow[];
  flow: FlowContent;
  flowIds: number[];
  flowCounts: { active: number; inactive: number; helper: number };
  connections: WorkflowsConnection[];
}

export type WorkflowsReadResult<K extends WorkflowsReadKind = WorkflowsReadKind> =
  WorkflowsReadResults[K];
