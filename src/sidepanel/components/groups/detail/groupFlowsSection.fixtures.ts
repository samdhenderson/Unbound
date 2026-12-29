/**
 * @module sidepanel/components/groups/detail/groupFlowsSection.fixtures
 * @description Fake Flows store states for the card's story and test. @see docs/testing.md
 */
import type { FlowContentState, FlowsCatalog, FlowsStore } from '../../../flows/flowsStore';
import type { SavedMentions } from '../../../flows/savedFlowsSchema';
import type { WorkflowsFlow } from '../../../../shared/workflows/types';

export const GROUP_ID = '00gFAKE7sales';
export const GROUP = { id: GROUP_ID, name: 'EMEA Sales' };

const flow = (id: number, name: string, on: boolean): WorkflowsFlow => ({
  id,
  externalId: `FAKE${id}`,
  name,
  description: null,
  on,
  helper: false,
  connectorType: null,
  folderId: 1,
  cards: [{ app: 'Okta', name: 'Add User to Group' }],
  createdAt: null,
  editedAt: null,
});

const FLOWS = [
  flow(11, 'Sales starter access', true),
  flow(12, 'Nightly group tidy', false),
  flow(13, 'Unrelated report', true),
];

const content = (flowId: number, groupId: string): FlowContentState => ({
  status: 'read',
  content: {
    flowId,
    order: null,
    steps: [
      {
        key: 's1',
        name: 'Add User to Group',
        app: 'Okta',
        connectionId: null,
        returns: [],
        fields: [{ key: 'gid', label: 'Group ID', value: { kind: 'text', text: groupId } }],
      },
    ],
  },
});

export const catalog = (over: Partial<FlowsCatalog> = {}): FlowsCatalog => ({
  folders: new Map([
    [
      1,
      {
        id: 1,
        externalId: 'FAKEF1',
        name: 'People Ops',
        parentPath: [],
        hasSubfolders: false,
        inProject: false,
      },
    ],
  ]),
  flows: new Map(FLOWS.map((f) => [f.id, f])),
  connections: new Map(),
  failedFolders: new Map(),
  unlistedFlowIds: [],
  connectionsFailed: false,
  projectsFailed: false,
  complete: true,
  readAt: 0,
  ...over,
});

/** Every flow read; the first two hold the group's id. */
export const ALL_READ: ReadonlyMap<number, FlowContentState> = new Map([
  [11, content(11, GROUP_ID)],
  [12, content(12, GROUP_ID)],
  [13, content(13, '00gFAKE0other')],
]);

export const NONE_HOLD: ReadonlyMap<number, FlowContentState> = new Map(
  FLOWS.map((f) => [f.id, content(f.id, '00gFAKE0other')]),
);

export const ONE_FAILED: ReadonlyMap<number, FlowContentState> = new Map([
  ...ALL_READ,
  [13, { status: 'failed', failure: { code: 'server', status: 503 } }],
]);

export const ONE_READ: ReadonlyMap<number, FlowContentState> = new Map([
  [11, content(11, GROUP_ID)],
]);

/** Flow 12's mention, saved two hours ago and not read since. */
export const saved = (
  over: Partial<SavedMentions['groups'][number]> = {},
): ReadonlyMap<number, SavedMentions> =>
  new Map([
    [
      12,
      {
        flowId: 12,
        editedAt: null,
        listReadAt: 1,
        readAt: Date.now() - 2 * 60 * 60 * 1000,
        groups: [
          { groupId: GROUP_ID, name: null, steps: [{ place: '5.B', card: 'Lookup' }], ...over },
        ],
      },
    ],
  ]);

export const listed = (over: Partial<FlowsCatalog> = {}): FlowsStore['list'] => ({
  status: 'ready',
  catalog: catalog(over),
  refreshing: false,
});

/** A store with a ready tab and nothing listed; every verb does nothing unless overridden. */
export const fakeFlowsStore = (over: Partial<FlowsStore> = {}): FlowsStore => ({
  tab: { status: 'ready', tabId: 1, origin: 'https://example.invalid' },
  list: { status: 'idle' },
  contents: new Map(),
  savedMentions: new Map(),
  clearSaved: async () => true,
  readingAll: null,
  groupLookup: false,
  startGroupLookup: () => {},
  openWorkflows: () => {},
  loadList: async () => {},
  readFlows: async () => {},
  readAll: async () => {},
  requestedFlowId: null,
  openFlow: () => {},
  clearRequestedFlow: () => {},
  ...over,
});
