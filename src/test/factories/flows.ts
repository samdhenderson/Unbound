/**
 * @module test/factories/flows
 * @description Made-up flows, catalogs and read steps for the Flows screens' tests and stories.
 */
import type { FlowField, FlowStep, WorkflowsFlow } from '../../shared/workflows/types';
import type { FlowContentState, FlowsCatalog } from '../../sidepanel/flows/flowsStore';

const NAMES = ['Shared', 'Helpers', 'Groups'];

/** Folder 3, at `Shared › Helpers › Groups`. */
const folders = new Map(
  NAMES.map((name, i) => [
    i + 1,
    {
      id: i + 1,
      externalId: `folderFAKE${i + 1}`,
      name,
      parentPath: NAMES.slice(0, i).map((_, at) => at + 1),
      hasSubfolders: i < NAMES.length - 1,
      inProject: false,
    },
  ]),
);

export const makeFlow = (
  id: number,
  name: string,
  rest: Partial<WorkflowsFlow> = {},
): WorkflowsFlow => ({
  id,
  externalId: `flowFAKE${id}`,
  name,
  description: null,
  on: true,
  helper: false,
  connectorType: null,
  folderId: 3,
  cards: [],
  createdAt: '2023-02-06T09:00:00.000Z',
  editedAt: '2026-09-15T09:00:00.000Z',
  ...rest,
});

export const makeCatalog = (
  flows: WorkflowsFlow[],
  rest: Partial<FlowsCatalog> = {},
): FlowsCatalog => ({
  folders,
  flows: new Map(flows.map((flow) => [flow.id, flow])),
  connections: new Map(),
  failedFolders: new Map(),
  unlistedFlowIds: [],
  connectionsFailed: false,
  projectsFailed: false,
  complete: true,
  readAt: 1,
  ...rest,
});

export const field = (label: string, value: FlowField['value']): FlowField => ({
  key: label,
  label,
  value,
});

export const step = (
  key: string,
  name: string,
  fields: FlowField[] = [],
  app: string | null = null,
): FlowStep => ({ key, name, app, connectionId: null, returns: [], fields });

/** Steps in the order given, or in no known order. */
export const readState = (flowId: number, steps: FlowStep[], ordered = true): FlowContentState => ({
  status: 'read',
  content: {
    flowId,
    steps,
    order: ordered ? steps.map(({ key }) => ({ stepKey: key, branches: [] })) : null,
  },
});

/** A flow that calls each of `ids` in turn. */
export const callsState = (flowId: number, ids: number[]): FlowContentState =>
  readState(
    flowId,
    ids.map((id, i) => step(`s${i}`, 'Call Flow', [field('Flow', { kind: 'flow', flowId: id })])),
  );

export const serverFailure: FlowContentState = {
  status: 'failed',
  failure: { code: 'server', status: 503 },
};
