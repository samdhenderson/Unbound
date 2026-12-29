/**
 * @module sidepanel/components/flows/flowsListFixtures
 * @description One made-up set of folders and flows, and a store over it, for the flows list's
 * stories and tests.
 */
import type { WorkflowsFlow, WorkflowsFolder } from '../../../shared/workflows/types';
import type { FlowListRow } from '../../flows/flowModel';
import type { FlowContentState, FlowsCatalog, FlowsStore } from '../../flows/flowsStore';

const folder = (
  id: number,
  name: string,
  parentPath: number[] = [],
  hasSubfolders = false,
): WorkflowsFolder => ({
  id,
  externalId: `folderFAKE${id}`,
  name,
  parentPath,
  hasSubfolders,
  inProject: false,
});

const FOLDERS = [
  folder(1, 'People Ops', [], true),
  folder(2, 'Onboarding', [1], true),
  folder(3, 'Sales', [1, 2]),
  folder(4, 'Shared', [], true),
  folder(5, 'Messaging', [4]),
];

const okta = (name: string) => ({ app: 'Okta', name });

const flow = (
  id: number,
  name: string,
  folderId: number,
  over: Partial<WorkflowsFlow> = {},
): WorkflowsFlow => ({
  id,
  externalId: `flowFAKE${id}`,
  name,
  description: null,
  on: true,
  helper: false,
  connectorType: null,
  folderId,
  cards: [okta('User Created'), okta('Add User to Group')],
  createdAt: '2024-03-11T09:00:00.000Z',
  editedAt: '2026-10-02T09:00:00.000Z',
  ...over,
});

const FLOWS = [
  flow(101, 'Sales starter access', 3, {
    description: 'Gives new sales hires their first groups.',
  }),
  flow(102, 'Welcome, EMEA sales (copy)', 3, { on: false }),
  flow(103, 'Contractor to employee conversion with manager approval (EMEA and APAC)', 1, {
    cards: [
      okta('User Profile Updated'),
      okta('Remove User from Group'),
      { app: null, name: 'If/Else' },
      { app: 'Jira', name: 'Create Issue' },
      { app: 'Gmail', name: 'Send Email' },
    ],
  }),
  flow(104, 'Post welcome message', 5, {
    helper: true,
    cards: [
      { app: null, name: 'Compose' },
      { app: 'Slack', name: 'Send Message to Channel' },
    ],
  }),
];

const byId = <T extends { id: number }>(items: T[]) =>
  new Map(items.map((item) => [item.id, item]));

/** A connector project, a folder four levels down and sixty apps, for the tree and the pickers. */
export const wideCatalog = (): FlowsCatalog => ({
  ...CATALOG,
  folders: byId([
    ...FOLDERS,
    folder(6, 'EMEA', [1, 2, 3]),
    folder(7, '2026 agency intake', [1, 2, 3, 6]),
    { ...folder(8, 'Badge system'), inProject: true },
  ]),
  flows: byId([
    ...FLOWS,
    ...Array.from({ length: 60 }, (_, i) =>
      flow(200 + i, `Sync app ${i + 1}`, 6 + (i % 2), {
        cards: [{ app: `App ${i + 1}`, name: 'Read Record' }],
      }),
    ),
    flow(300, 'Create badge', 8, { connectorType: 'Action' }),
  ]),
});

/** The group id the read steps hold. */
export const SALES_GROUP_ID = '00gFAKE7sales';

/** Four flows in five folders, all listed. */
export const CATALOG: FlowsCatalog = {
  folders: byId(FOLDERS),
  flows: byId(FLOWS),
  connections: new Map(),
  failedFolders: new Map(),
  unlistedFlowIds: [],
  connectionsFailed: false,
  projectsFailed: false,
  complete: true,
  readAt: 1_760_000_000_000,
};

/** A catalog of `count` flows in one folder, for the paging. */
export const longCatalog = (count: number): FlowsCatalog => ({
  ...CATALOG,
  flows: byId(
    Array.from({ length: count }, (_, i) =>
      flow(1000 + i, `Copied flow ${String(i + 1).padStart(4, '0')}`, 3),
    ),
  ),
});

const readFlow = (flowId: number, groupId: string): FlowContentState => ({
  status: 'read',
  content: {
    flowId,
    steps: [
      { key: 'a', name: 'User Created', app: 'Okta', connectionId: null, returns: [], fields: [] },
      {
        key: 'b',
        name: 'Add User to Group',
        app: 'Okta',
        connectionId: null,
        returns: [],
        fields: [{ key: 'groupId', label: 'Group ID', value: { kind: 'text', text: groupId } }],
      },
    ],
    order: null,
  },
});

/** Every flow's steps, two of them holding {@link SALES_GROUP_ID}. */
export const CONTENTS: ReadonlyMap<number, FlowContentState> = new Map([
  [101, readFlow(101, SALES_GROUP_ID)],
  [102, readFlow(102, SALES_GROUP_ID)],
  [103, readFlow(103, '00gFAKE8emea')],
  [104, readFlow(104, '00gFAKE9vpn')],
]);

/** One list row, as the pure functions build it. */
export const rowFor = (flowId: number, over: Partial<FlowListRow> = {}): FlowListRow => {
  const listed = FLOWS.find((candidate) => candidate.id === flowId) ?? FLOWS[0];
  return {
    flow: listed,
    folderPath: ['People Ops', 'Onboarding', 'Sales'],
    uses: listed.cards.map((card) => card.name).sort(),
    places: [],
    ...over,
  };
};

const noop = () => {};
const settled = async () => {};

/** A store with a ready tab and {@link CATALOG} listed, no steps read. */
export const makeFlowsStore = (over: Partial<FlowsStore> = {}): FlowsStore => ({
  tab: { status: 'ready', tabId: 2, origin: 'https://example.workflows.okta.com' },
  list: { status: 'ready', catalog: CATALOG, refreshing: false },
  contents: new Map(),
  savedMentions: new Map(),
  clearSaved: async () => true,
  readingAll: null,
  groupLookup: false,
  startGroupLookup: noop,
  openWorkflows: noop,
  loadList: settled,
  readFlows: settled,
  readAll: settled,
  requestedFlowId: null,
  openFlow: noop,
  clearRequestedFlow: noop,
  ...over,
});
