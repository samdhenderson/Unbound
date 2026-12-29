/**
 * @module sidepanel/components/UsersTab.staleAfterWrite.test
 * @description What the user page and Compare show after a write moved someone's access, and
 * what the top bar's Refresh re-reads there.
 *
 * The stub behind `chrome.runtime.sendMessage` is a small org with state: saving
 * `department: Design` puts Ada in the Design group and gives her its app, as a group rule
 * would. A panel that keeps its old lists therefore disagrees with the org, which is the bug.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UsersTab from './UsersTab';
import { useAppRefresh } from '../hooks/useRefreshSubject';
import { peek, resetEntityCache, setEntry } from '../cache/entityCache';
import { cacheKeys } from '../cache/keys';

vi.mock('../hooks/useUserContext', () => ({
  useUserContext: () => ({ userInfo: null, isLoading: false, oktaOrigin: null }),
}));

vi.mock('../../shared/undoManager', () => ({
  logAction: vi.fn(),
  logBulkRemoveAction: vi.fn(),
  logFailedMembershipRun: vi.fn(),
  logBulkAddAction: vi.fn(),
  getUndoHistory: vi.fn(async () => ({ actions: [] })),
}));

const runtimeSendMessage = vi.fn();

globalThis.chrome = {
  runtime: {
    sendMessage: runtimeSendMessage,
    getURL: (p: string) => p,
    onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
  },
  tabs: { sendMessage: vi.fn().mockResolvedValue({ success: false }) },
  storage: { local: { get: vi.fn(), set: vi.fn(), remove: vi.fn() } },
} as unknown as typeof chrome;

const ADA_ID = '00uFAKEada000001';
const BOB_ID = '00uFAKEbob000001';

interface Person {
  department: string;
  groups: string[];
  apps: string[];
}

/** The org's current truth, by user id. */
let org: Record<string, Person>;
/** When set, the user reads fail while every list still answers. */
let failProfileReads = false;

const NAMES: Record<string, [string, string]> = {
  [ADA_ID]: ['Ada', 'Lovelace'],
  [BOB_ID]: ['Bob', 'Compared'],
};

const userRow = (id: string) => ({
  id,
  status: 'ACTIVE',
  created: '2020-01-01T00:00:00.000Z',
  lastUpdated: `2026-01-01T00:00:00.000Z-${org[id].department}`,
  profile: {
    firstName: NAMES[id][0],
    lastName: NAMES[id][1],
    email: `${NAMES[id][0].toLowerCase()}@example.com`,
    login: `${NAMES[id][0].toLowerCase()}@example.com`,
    department: org[id].department,
  },
});

/** What the org's rule does when someone's department becomes Design. */
function applyRule(id: string): void {
  if (org[id].department !== 'Design') return;
  org[id].groups = [...new Set([...org[id].groups, 'Design'])];
  org[id].apps = [...new Set([...org[id].apps, 'Figma'])];
}

/** The app each group grants. */
const GRANTS: Record<string, string> = { Design: 'Figma', Ops: 'Pager' };

interface Message {
  action: string;
  endpoint: string;
  method?: string;
  body?: { profile?: Record<string, string> };
}

function answer(msg: Message): unknown {
  const { endpoint } = msg;
  const ok = (data: unknown) => ({ success: true, status: 200, data, headers: {} });

  if (/^\/api\/v1\/users\?/.test(endpoint)) return ok([userRow(BOB_ID)]);

  const groups = /^\/api\/v1\/users\/([^/?]+)\/groups/.exec(endpoint);
  if (groups) {
    return ok(
      org[groups[1]].groups.map((name) => ({
        id: `00gFAKE${name}`,
        type: 'OKTA_GROUP',
        profile: { name },
      })),
    );
  }

  if (/^\/api\/v1\/groups\?/.test(endpoint)) {
    return ok([{ id: '00gFAKEDesign', type: 'OKTA_GROUP', profile: { name: 'Design' } }]);
  }
  const added = /^\/api\/v1\/groups\/00gFAKE(\w+)\/users\/([^/?]+)$/.exec(endpoint);
  if (added && msg.method === 'PUT') {
    org[added[2]].groups.push(added[1]);
    org[added[2]].apps.push(GRANTS[added[1]]);
    return { success: true, status: 204, data: null, headers: {} };
  }

  const user = /^\/api\/v1\/users\/([^/?]+)$/.exec(endpoint);
  if (user) {
    const id = user[1];
    if (msg.method === 'POST') {
      org[id].department = msg.body?.profile?.department ?? org[id].department;
      applyRule(id);
    } else if (failProfileReads) {
      return { success: false, status: 500, error: 'boom' };
    }
    return ok(userRow(id));
  }

  if (/^\/api\/v1\/apps\?/.test(endpoint)) {
    const id = Object.keys(org).find((key) => endpoint.includes(key));
    return ok(
      (id ? org[id].apps : []).map((label) => ({
        id: `0oaFAKE${label}`,
        name: label.toLowerCase(),
        label,
        status: 'ACTIVE',
      })),
    );
  }
  if (/^\/api\/v1\/groups\/rules/.test(endpoint)) return ok([]);
  if (endpoint === '/api/v1/meta/schemas/user/default') {
    const department = {
      title: 'Department',
      type: 'string',
      mutability: 'READ_WRITE',
      master: { type: 'OKTA' },
    };
    return ok({ definitions: { base: { properties: { department } } } });
  }
  return { success: false, status: 404, error: `unrouted: ${endpoint}` };
}

/** The tab with the top bar's one refresh control beside it, as `App` renders them. */
function Panel() {
  const { subjectName, refresh } = useAppRefresh(() => {});
  return (
    <>
      <button type="button" onClick={refresh}>
        {subjectName === null ? 'Refresh' : `Refresh ${subjectName}`}
      </button>
      <UsersTab targetTabId={1} selectedUserId={ADA_ID} />
    </>
  );
}

type Uev = ReturnType<typeof userEvent.setup>;

const detail = () => within(screen.getByTestId('user-detail-view'));
const compare = () => within(screen.getByTestId('user-comparison-view'));
/** A detail pane's tab, whose name carries its count once the list has loaded. */
const paneTab = (name: RegExp) => detail().getByRole('tab', { name });

async function openAda(uev: Uev, groups = '1'): Promise<void> {
  render(<Panel />);
  await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' });
  await waitFor(() => expect(paneTab(/Groups/)).toHaveTextContent(groups));
  await uev.click(paneTab(/Apps/));
  await detail().findByText('Slack');
}

async function setDepartmentToDesign(
  uev: Uev,
  scope: ReturnType<typeof within>,
  edit: RegExp,
  from = 'Engineering',
) {
  await uev.click(await scope.findByRole('button', { name: edit }));
  const field = await scope.findByDisplayValue(from);
  await uev.clear(field);
  await uev.type(field, 'Design');
  await uev.click(scope.getByRole('button', { name: /^Save/ }));
  await uev.click(
    within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save changes' }),
  );
}

async function compareWithBob(uev: Uev, match = '50%'): Promise<void> {
  await uev.click(detail().getByRole('button', { name: /Compare/ }));
  await uev.type(compare().getByPlaceholderText('Search users...'), 'bob');
  await uev.click(
    await compare().findByRole(
      'button',
      { name: 'Compare with this user', description: 'Bob Compared' },
      { timeout: 3000 },
    ),
  );
  await compare().findByText(match, {}, { timeout: 3000 });
}

beforeEach(() => {
  vi.clearAllMocks();
  resetEntityCache();
  failProfileReads = false;
  org = {
    [ADA_ID]: { department: 'Engineering', groups: ['Everyone'], apps: ['Slack'] },
    [BOB_ID]: {
      department: 'Design',
      groups: ['Everyone', 'Design'],
      apps: ['Slack', 'Figma'],
    },
  };
  runtimeSendMessage.mockImplementation(async (msg: Message) =>
    msg.action === 'scheduleApiRequest' ? answer(msg) : { success: false },
  );
});

describe('the user page after a profile save moved access', () => {
  it('shows the new app count and list, not the ones from before the save', async () => {
    const uev = userEvent.setup();
    await openAda(uev);
    await uev.click(paneTab(/Profile/));
    await setDepartmentToDesign(uev, detail(), /^Edit/);

    await waitFor(() => expect(paneTab(/Groups/)).toHaveTextContent('2'));
    await waitFor(() => expect(paneTab(/Apps/)).toHaveTextContent('2'));
    await uev.click(paneTab(/Apps/));
    expect(await detail().findByText('Figma')).toBeInTheDocument();
  });
});

describe('the user page after Add group', () => {
  it('shows the apps the added group grants', async () => {
    const uev = userEvent.setup();
    await openAda(uev);
    await uev.click(detail().getByRole('button', { name: 'Add group' }));
    const modal = within(await screen.findByRole('dialog'));
    await uev.type(modal.getByPlaceholderText('Type to search by group name...'), 'des');
    await uev.click(await modal.findByText('Design'));
    await uev.click(modal.getByRole('button', { name: /^Add/ }));

    expect(await detail().findByText('Figma')).toBeInTheDocument();
  });
});

describe('Refresh on the user page', () => {
  it('names the user and re-reads their profile, groups and apps', async () => {
    const uev = userEvent.setup();
    await openAda(uev);

    // Changed elsewhere, so nothing in the panel knows.
    org[ADA_ID].department = 'Design';
    applyRule(ADA_ID);
    await uev.click(screen.getByRole('button', { name: 'Refresh Ada Lovelace' }));

    expect(await detail().findByText('Figma')).toBeInTheDocument();
    await waitFor(() => expect(paneTab(/Groups/)).toHaveTextContent('2'));
    await uev.click(paneTab(/Profile/));
    await waitFor(() => expect(detail().queryByText('Engineering')).not.toBeInTheDocument());
    expect(detail().getAllByText('Design').length).toBeGreaterThan(0);
  });

  it('keeps an app count that is on screen when another pane is open', async () => {
    const uev = userEvent.setup();
    await openAda(uev);
    await uev.click(paneTab(/Groups/));
    org[ADA_ID].apps.push('Figma');
    await uev.click(screen.getByRole('button', { name: 'Refresh Ada Lovelace' }));

    await waitFor(() => expect(paneTab(/Apps/)).toHaveTextContent('2'));
  });

  it('leaves an app list nobody opened unread', async () => {
    const uev = userEvent.setup();
    render(<Panel />);
    await waitFor(() => expect(paneTab(/Groups/)).toHaveTextContent('1'));
    org[ADA_ID].groups.push('Design');
    await uev.click(screen.getByRole('button', { name: 'Refresh Ada Lovelace' }));

    await waitFor(() => expect(paneTab(/Groups/)).toHaveTextContent('2'));
    const appReads = runtimeSendMessage.mock.calls.filter(([msg]) =>
      (msg as Message).endpoint?.startsWith('/api/v1/apps'),
    );
    expect(appReads).toHaveLength(0);
  });

  it('says so when the profile could not be re-read, and still re-reads the lists', async () => {
    const uev = userEvent.setup();
    await openAda(uev);
    failProfileReads = true;
    org[ADA_ID].apps.push('Figma');
    await uev.click(screen.getByRole('button', { name: 'Refresh Ada Lovelace' }));

    expect(await screen.findByText(/Ada Lovelace’s profile was not re-read/)).toBeInTheDocument();
    expect(await detail().findByText('Figma')).toBeInTheDocument();
  });
});

describe('Compare after the context user was edited', () => {
  it('recomputes the match from the groups and apps the save produced', async () => {
    const uev = userEvent.setup();
    await openAda(uev);
    await compareWithBob(uev);
    await uev.click(compare().getByRole('tab', { name: /Attributes/ }));
    await setDepartmentToDesign(uev, compare(), /Edit.*Ada/);

    expect(await compare().findByText('100%', {}, { timeout: 3000 })).toBeInTheDocument();
  });

  it("drops the compared user's saved app list when their own column is edited", async () => {
    const uev = userEvent.setup();
    // Compare lists only the attributes that differ, so it must not equal Ada's.
    org[BOB_ID].department = 'Sales';
    setEntry(cacheKeys.userApps(BOB_ID), { apps: [], complete: true });
    await openAda(uev);
    await compareWithBob(uev);
    await uev.click(compare().getByRole('tab', { name: /Attributes/ }));
    await setDepartmentToDesign(uev, compare(), /Edit.*Bob/, 'Sales');

    await waitFor(() => expect(peek(cacheKeys.userApps(BOB_ID))).toBeNull());
  });

  it.each([
    ['the context user', /Add.*Ada/],
    ['the compared user', /Add.*Bob/],
  ])('re-reads the apps after a group is copied onto %s', async (_who, add) => {
    const uev = userEvent.setup();
    org[ADA_ID].groups.push('Ops');
    org[ADA_ID].apps.push('Pager');
    await openAda(uev, '2');
    await compareWithBob(uev, '33%');
    await uev.click(compare().getByRole('tab', { name: /Groups/ }));
    await uev.click(await compare().findByRole('button', { name: add }));
    // Two of three groups shared, and two of three apps. On the groups alone it is 50%.
    expect(await compare().findByText('67%', {}, { timeout: 3000 })).toBeInTheDocument();
  });

  it('re-reads both users from the top bar', async () => {
    const uev = userEvent.setup();
    await openAda(uev);
    await compareWithBob(uev);

    org[ADA_ID].department = 'Design';
    applyRule(ADA_ID);
    await uev.click(screen.getByRole('button', { name: 'Refresh Ada Lovelace and Bob Compared' }));

    expect(await compare().findByText('100%', {}, { timeout: 3000 })).toBeInTheDocument();
  });
});
