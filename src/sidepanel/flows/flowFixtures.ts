/**
 * @module sidepanel/flows/flowFixtures
 * @description Made-up Larkspur Labs flows for stories and tests: folders, a helper chain with a
 * repeat and a loop, and group ids inside branches. Every id is a placeholder.
 */
import type {
  FlowContent,
  FlowField,
  FlowFieldValue,
  FlowStep,
  FlowStepNode,
  WorkflowsConnection,
  WorkflowsFlow,
  WorkflowsFolder,
} from '../../shared/workflows/types';
import type { FlowContentState, FlowsCatalog } from './flowsStore';

export const GROUP_IDS = {
  fieldSales: '00gFAKEfieldsales001',
  emeaStaff: '00gFAKEemeaallstaff1',
  vpn: '00gFAKEvpncontract01',
  /** In no flow. */
  payroll: '00gFAKEpayrollteam01',
};

export const FLOW_IDS = {
  salesStarter: 1,
  conversion: 2,
  groupTidy: 3,
  welcomeCopy: 4,
  contractorWelcome: 5,
  postWelcome: 6,
  onboard: 7,
  addStarterGroups: 8,
  audit: 9,
  /** A helper nothing calls. */
  badgePhoto: 10,
  reminder: 11,
  orderLaptop: 12,
  findGroups: 13,
  /** Calls `retry`, which calls it back. */
  orgChart: 14,
  retry: 15,
  ticket: 16,
};

const CONNECTIONS: WorkflowsConnection[] = [
  { id: 901, name: 'Larkspur Okta', app: 'Okta' },
  { id: 902, name: 'People Ops Slack', app: 'Slack' },
  { id: 903, name: 'Welcome mailbox', app: 'Gmail' },
];

interface StepSpec {
  name: string;
  app: string | null;
  fields: [label: string, value: FlowFieldValue][];
  then?: StepSpec[];
  else?: StepSpec[];
}

const text = (value: string): FlowFieldValue => ({ kind: 'text', text: value });
const mapped = (fromStep: string): FlowFieldValue => ({ kind: 'mapped', fromStep });
const card = (
  name: string,
  app: string | null = null,
  ...fields: StepSpec['fields']
): StepSpec => ({ name, app, fields });
const calls = (name: string, flowId: number) =>
  card(name, null, ['Flow', { kind: 'flow', flowId }]);
const inGroup = (name: string, id: string) => card(name, 'Okta', ['Group ID', text(id)]);

interface FlowSpec {
  id: number;
  name: string;
  folder: string;
  editedAt: string | null;
  steps: StepSpec[];
  description?: string;
  off?: boolean;
  helper?: boolean;
}

const FLOWS: FlowSpec[] = [
  {
    id: FLOW_IDS.salesStarter,
    name: 'Sales starter access',
    description: 'Gives new sales hires in EMEA their first groups.',
    folder: 'People Ops/Onboarding/Sales/EMEA',
    editedAt: '2026-10-02T09:00:00.000Z',
    steps: [
      card('User Created', 'Okta'),
      card('Read User', 'Okta', ['User', mapped('User Created')]),
      card('Continue If', null, ['Value', mapped('Read User')], ['Compare to', text('Sales')]),
      inGroup('Add User to Group', GROUP_IDS.fieldSales),
      calls('Call Flow', FLOW_IDS.postWelcome),
    ],
  },
  {
    id: FLOW_IDS.conversion,
    name: 'Contractor to employee conversion with manager approval (EMEA and APAC)',
    folder: 'People Ops/Changes/Contractors/Conversions',
    editedAt: '2026-11-28T09:00:00.000Z',
    steps: [
      card('User Profile Updated', 'Okta'),
      card('Read User', 'Okta', ['User', mapped('User Profile Updated')]),
      card('Compare', null, ['Value', text('Employee')]),
      card('Search Rows', 'Tables', ['Table', { kind: 'table' }]),
      {
        ...card('If/Else', null, ['Value', mapped('Search Rows')], ['Compare to', text('Yes')]),
        then: [
          inGroup('Remove User from Group', GROUP_IDS.vpn),
          inGroup('Add User to Group', GROUP_IDS.emeaStaff),
          card('Search Groups', 'Okta', ['Name', mapped('Search Rows')]),
          card('Add User to Group', 'Okta', ['Group ID', mapped('Search Groups')]),
          card('larkspur_hr.sync_worker_v2', null, ['Fields', { kind: 'unrecognised' }]),
        ],
        else: [
          card('Send Message to Channel', 'Slack', ['Channel', text('#people-ops')]),
          card(
            'Create Issue',
            'Jira',
            ['Project', text('People Ops')],
            ['Notes', { kind: 'blank' }],
          ),
        ],
      },
      card('Update Row', 'Tables', ['Table', { kind: 'table' }]),
      calls('Call Flow', FLOW_IDS.postWelcome),
      card('Send Email', 'Gmail', ['To', mapped('Read User')], ['Subject', text('Welcome aboard')]),
    ],
  },
  {
    id: FLOW_IDS.groupTidy,
    name: 'Nightly group tidy',
    folder: 'IT/Schedules/Groups/Cleanup',
    editedAt: '2025-08-14T09:00:00.000Z',
    off: true,
    steps: [
      card('Scheduled Flow'),
      inGroup('List Group Members', GROUP_IDS.fieldSales),
      card('For Each', null, ['Flow', { kind: 'blank' }]),
      inGroup('Remove User from Group', GROUP_IDS.fieldSales),
    ],
  },
  {
    id: FLOW_IDS.welcomeCopy,
    name: 'Welcome, EMEA sales (copy)',
    folder: 'People Ops/Onboarding/Sales/EMEA',
    editedAt: '2025-02-01T09:00:00.000Z',
    off: true,
    steps: [
      card('User Created', 'Okta'),
      inGroup('Add User to Group', GROUP_IDS.fieldSales),
      card('Send Email', 'Gmail', ['Subject', text('Hello from sales')]),
    ],
  },
  {
    id: FLOW_IDS.contractorWelcome,
    name: 'Contractor welcome',
    folder: 'People Ops/Onboarding/Contractors/2024',
    editedAt: '2026-01-20T09:00:00.000Z',
    steps: [
      card('User Created', 'Okta'),
      card('Add User to Group', 'Okta', ['Group ID', mapped('User Created')]),
      card('Call Flow', null, ['Flow', { kind: 'blank' }]),
    ],
  },
  {
    id: FLOW_IDS.postWelcome,
    name: 'Post welcome message',
    folder: 'Shared/Helpers/Messaging/Slack',
    editedAt: '2026-07-07T09:00:00.000Z',
    helper: true,
    steps: [
      card('Helper Flow'),
      card('Compose', null, ['Message', text('Say hello to our new colleague')]),
      card('Send Message to Channel', 'Slack', ['Message', mapped('Compose')]),
    ],
  },
  {
    id: FLOW_IDS.onboard,
    name: 'Onboard a new hire',
    folder: 'People Ops/Onboarding/All staff',
    editedAt: '2026-12-01T09:00:00.000Z',
    steps: [
      card('User Created', 'Okta'),
      card('Read User', 'Okta', ['User', mapped('User Created')]),
      calls('For Each', FLOW_IDS.addStarterGroups),
      calls('Call Flow', FLOW_IDS.orderLaptop),
      card('Update User', 'Okta', ['User', mapped('Read User')]),
      calls('Call Flow', FLOW_IDS.addStarterGroups),
      calls('Call Flow', FLOW_IDS.postWelcome),
    ],
  },
  {
    id: FLOW_IDS.addStarterGroups,
    name: 'Add starter groups',
    folder: 'Shared/Helpers/Groups',
    editedAt: '2026-09-15T09:00:00.000Z',
    helper: true,
    steps: [
      card('Helper Flow'),
      calls('Reduce', FLOW_IDS.findGroups),
      card('Add User to Group', 'Okta', ['Group ID', mapped('Reduce')]),
      calls('Call Flow', FLOW_IDS.retry),
      card('Return'),
    ],
  },
  {
    id: FLOW_IDS.audit,
    name: 'Write to audit table',
    folder: 'Shared/Helpers/Utilities',
    editedAt: '2024-05-20T09:00:00.000Z',
    helper: true,
    steps: [
      card('Helper Flow'),
      card('Create Row', 'Tables', ['Table', { kind: 'table' }]),
      card('Return'),
    ],
  },
  {
    id: FLOW_IDS.badgePhoto,
    name: 'Reset a badge photo',
    folder: 'IT/Helpers/Badges',
    editedAt: '2024-01-22T09:00:00.000Z',
    helper: true,
    steps: [card('Helper Flow'), card('Update User', 'Okta', ['User', mapped('Helper Flow')])],
  },
  {
    id: FLOW_IDS.reminder,
    name: 'Approval reminder',
    folder: 'People Ops/Changes/Contractors/Reminders',
    editedAt: null,
    steps: [
      card('Scheduled Flow'),
      card('Search Rows', 'Tables', ['Table', { kind: 'table' }]),
      card('Send Message to Channel', 'Slack', ['Channel', text('#approvals')]),
    ],
  },
  {
    id: FLOW_IDS.orderLaptop,
    name: 'Order a laptop',
    folder: 'IT/Helpers/Hardware',
    editedAt: '2026-03-03T09:00:00.000Z',
    helper: true,
    steps: [
      card('Helper Flow'),
      calls('Call Flow', FLOW_IDS.findGroups),
      calls('Call Flow', FLOW_IDS.ticket),
    ],
  },
  {
    id: FLOW_IDS.findGroups,
    name: 'Find the right groups',
    folder: 'Shared/Helpers/Groups',
    editedAt: '2026-02-11T09:00:00.000Z',
    helper: true,
    steps: [card('Helper Flow'), card('Compose'), calls('Call Flow', FLOW_IDS.orgChart)],
  },
  {
    id: FLOW_IDS.orgChart,
    name: 'Read the org chart',
    folder: 'Shared/Helpers/HR',
    editedAt: '2026-02-12T09:00:00.000Z',
    helper: true,
    steps: [card('Helper Flow'), calls('Call Flow', FLOW_IDS.retry)],
  },
  {
    id: FLOW_IDS.retry,
    name: 'Wait and try again',
    folder: 'Shared/Helpers/Utilities',
    editedAt: '2026-02-13T09:00:00.000Z',
    helper: true,
    steps: [card('Helper Flow'), card('Wait For'), calls('Call Flow', FLOW_IDS.orgChart)],
  },
  {
    id: FLOW_IDS.ticket,
    name: 'Open an IT ticket',
    folder: 'IT/Helpers/Tickets',
    editedAt: '2026-05-05T09:00:00.000Z',
    helper: true,
    steps: [card('Helper Flow'), card('Create Issue', 'Jira', ['Project', text('IT')])],
  },
];

const fakeExternalId = (prefix: string, id: number) =>
  `${prefix}FAKE${String(id).padStart(4, '0')}`;

/** Folders for these `/` paths, parents included. */
function foldersFor(paths: string[]): Map<string, WorkflowsFolder> {
  const folders = new Map<string, WorkflowsFolder>();
  for (const path of paths) {
    const parentPath: number[] = [];
    path.split('/').forEach((name, depth, names) => {
      const at = names.slice(0, depth + 1).join('/');
      const id = folders.get(at)?.id ?? 101 + folders.size;
      const hasSubfolders = depth < names.length - 1 || folders.get(at)?.hasSubfolders === true;
      folders.set(at, {
        id,
        externalId: fakeExternalId('folder', id),
        name,
        parentPath: [...parentPath],
        hasSubfolders,
        inProject: false,
      });
      parentPath.push(id);
    });
  }
  return folders;
}

function contentOf({ id, steps: specs }: FlowSpec): FlowContent {
  const steps: FlowStep[] = [];
  const level = (list: StepSpec[]): FlowStepNode[] =>
    list.map((spec) => {
      const stepKey = `s${steps.length + 1}`;
      const fields = spec.fields.map(([label, value], at): FlowField => ({
        key: `f${at + 1}`,
        label,
        value,
      }));
      const connectionId = CONNECTIONS.find(({ app }) => app === spec.app)?.id ?? null;
      steps.push({
        key: stepKey,
        name: spec.name,
        app: spec.app,
        connectionId,
        returns: [],
        fields,
      });
      const branches: FlowStepNode['branches'] = [];
      if (spec.then) branches.push({ when: 'Then', steps: level(spec.then) });
      if (spec.else) branches.push({ when: 'Else', steps: level(spec.else) });
      return { stepKey, branches };
    });
  const order = level(specs);
  return { flowId: id, steps, order };
}

/** A catalog of these records, complete unless told otherwise. */
export function makeCatalog(
  flows: WorkflowsFlow[],
  folders: WorkflowsFolder[] = [],
  overrides: Partial<FlowsCatalog> = {},
): FlowsCatalog {
  return {
    folders: new Map(folders.map((folder) => [folder.id, folder])),
    flows: new Map(flows.map((flow) => [flow.id, flow])),
    connections: new Map(CONNECTIONS.map((connection) => [connection.id, connection])),
    failedFolders: new Map(),
    unlistedFlowIds: [],
    connectionsFailed: false,
    projectsFailed: false,
    complete: true,
    readAt: Date.parse('2026-12-20T09:00:00.000Z'),
    ...overrides,
  };
}

/** Contents of these flows, every one read. */
export function readContents(contents: FlowContent[]): Map<number, FlowContentState> {
  return new Map(contents.map((content) => [content.flowId, { status: 'read', content }]));
}

const folderByPath = foldersFor(FLOWS.map(({ folder }) => folder));
const allContents = FLOWS.map(contentOf);

/** Sixteen flows in their folders. */
export const LARKSPUR_CATALOG: FlowsCatalog = makeCatalog(
  FLOWS.map((spec, at): WorkflowsFlow => {
    const cards = new Map(
      allContents[at].steps.map(({ app, name }) => [`${app}/${name}`, { app, name }]),
    );
    return {
      id: spec.id,
      externalId: fakeExternalId('flow', spec.id),
      name: spec.name,
      description: spec.description ?? null,
      on: !spec.off,
      helper: spec.helper ?? false,
      connectorType: null,
      folderId: folderByPath.get(spec.folder)?.id ?? 0,
      cards: [...cards.values()],
      createdAt: '2023-02-06T09:00:00.000Z',
      editedAt: spec.editedAt,
    };
  }),
  [...folderByPath.values()],
);

/** Every Larkspur flow, read. */
export const LARKSPUR_CONTENTS: ReadonlyMap<number, FlowContentState> = readContents(allContents);
