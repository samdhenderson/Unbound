/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://example.workflows.okta.com/app/folders" }
 *
 * The whole path in one test: a press, the store, the reader, the real scheduler, the real
 * content-script read over a scripted Workflows API, and back to what the panel shows. The page
 * address is a Workflows one because the content-script half refuses any other.
 */
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { handleReadWorkflows } from '../../content/workflowsRead';
import { ApiScheduler } from '../../shared/scheduler/apiScheduler';
import { parseWorkflowsRead } from '../../shared/workflows/reads';
import { withAddressBar } from '../../test/harness/addressBar';
import FlowsTab from '../components/FlowsTab';
import GroupFlowsSection from '../components/groups/detail/GroupFlowsSection';
import { FlowsProvider } from './FlowsProvider';

const ORG = 'https://example.okta.com';
const GROUP_ID = '00gFAKE0000000000001';
const SECRET = 'fake-client-token';
const WORKFLOWS_TAB = {
  id: 5,
  windowId: 1,
  active: true,
  url: 'https://example.workflows.okta.com/app/folders',
};

const folderRow = (id: number, name: string, path: string | null, hasSubfolders?: boolean) => ({
  id,
  external_id: `folderFAKE${id}`,
  name,
  code: null,
  path,
  hasSubfolders,
});
const flowRow = (id: number, name: string, helper = false) => ({
  id,
  external_id: `flowFAKE${id}`,
  name,
  description: null,
  active: true,
  channel_key: helper ? 'control' : 'okta',
  channel_method: helper ? 'callable' : 'userCreated',
  client_token: SECRET,
  display: { preview: [{ kernel: false, module: 'okta', name: 'addNewUserToGroup' }] },
  created: '2026-01-01T00:00:00.000Z',
  edited: '2026-03-03T00:00:00.000Z',
});
const card = (id: string, name: string, key: string, label: string, value: unknown) => ({
  uuid: id,
  address: 'root:channels:http:okta:1.0.0:any',
  node: {
    data: { name },
    model: {
      config: null,
      inputs: { data: { [`k-${id}`]: { key, metadata: { displayname: label }, value } } },
    },
  },
});

/** What the scripted Workflows answers, by path. */
const ANSWERS: Record<string, unknown> = {
  '/app/api/org': { id: 7 },
  '/app/api/group?org_id=7': [folderRow(10, 'People Ops', null)],
  '/app/api/group?org_id=7&path=10': [folderRow(11, 'Sales', '10', false)],
  '/app/api/flo?group_id=10': [],
  '/app/api/flo?group_id=11': [flowRow(101, 'Starter access'), flowRow(102, 'Add groups', true)],
  '/app/api/integration-projects': [],
  '/app/api/config?org_id=7': [],
  '/app/api/org/flostats': { 101: {}, 102: {} },
  '/app/api/publisher/flo/101': {
    flo: {
      methods: [card('c1', 'Call Flow', 'flo', 'Flow', { type: 'flo', data: 102 })],
      orderings: {},
    },
  },
  '/app/api/publisher/flo/102': {
    flo: {
      methods: [
        card('c1', 'Add User to Group', 'id', 'Group ID', { type: 'string', data: GROUP_ID }),
      ],
      orderings: {},
    },
  },
};

const fetchMock = globalThis.fetch as unknown as Mock;
const originalChrome = globalThis.chrome;
let scheduler: ApiScheduler;
let signedIn: boolean;

const event = () => ({ addListener: vi.fn(), removeListener: vi.fn() });

beforeEach(() => {
  signedIn = true;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => {
    const body = ANSWERS[url.slice(window.location.origin.length)];
    return new Response(JSON.stringify(body ?? {}), {
      status: !signedIn ? 401 : body === undefined ? 404 : 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  globalThis.chrome = {
    ...originalChrome,
    runtime: {
      ...originalChrome?.runtime,
      // The background's two Workflows-facing messages, over the real scheduler.
      sendMessage: async (message: Record<string, unknown>) => {
        if (message.action !== 'scheduleWorkflowsRead') return { success: true };
        const read = parseWorkflowsRead(message.read);
        if (!read) throw new Error('the background would refuse this read');
        return scheduler.scheduleWorkflowsRead(read, {
          tabId: message.tabId as number,
          priority: 'normal',
          reason: message.reason as string,
          planId: message.planId as string | undefined,
        });
      },
    },
    tabs: {
      query: async () => [WORKFLOWS_TAB],
      get: async () => WORKFLOWS_TAB,
      sendMessage: async (tabId: number, message: { action: string; read: unknown }) => {
        expect([tabId, message.action]).toEqual([5, 'readWorkflows']);
        return handleReadWorkflows(message.read);
      },
      onUpdated: event(),
      onActivated: event(),
      onRemoved: event(),
      onReplaced: event(),
    },
  } as unknown as typeof chrome;
  scheduler = new ApiScheduler({ maxRetries: 0 });
});

afterEach(() => {
  scheduler.stop();
  globalThis.chrome = originalChrome;
});

/** The group card and the Flows section, one at a time, as `App` shows them. */
const GROUP = { id: GROUP_ID, name: 'EMEA Sales' };

const Panel = ({ start }: { start: 'group' | 'flows' }) => {
  const [section, setSection] = useState(start);
  return (
    <FlowsProvider oktaOrigin={ORG} targetTabId={1} onShowFlows={() => setSection('flows')}>
      {section === 'group' ? (
        <GroupFlowsSection group={GROUP} />
      ) : (
        withAddressBar('flows', <FlowsTab isActive oktaOrigin={ORG} />)
      )}
    </FlowsProvider>
  );
};

const slow = { timeout: 5000 };

describe('the path from a press to Workflows and back', () => {
  it('lists flows, opens one, and shows what it calls', async () => {
    render(<Panel start="flows" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Load Flows' }));

    await userEvent.click(await screen.findByRole('button', { name: 'People Ops' }, slow));
    await userEvent.click(screen.getByRole('button', { name: 'Sales' }));
    expect(screen.getByRole('button', { description: 'Starter access' })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'All flows' }));
    const row = screen.getByRole('button', { description: 'Starter access' });
    expect(screen.getAllByText('People Ops › Sales')).toHaveLength(2);
    expect(screen.getByTestId('flows-count-line')).toHaveTextContent('Showing 2 of 2');

    await userEvent.click(row);
    const calls = await screen.findByRole('heading', { name: 'Calls' }, slow);
    expect(calls).toBeVisible();
    expect(await screen.findByText('1 flow', undefined, slow)).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Add groups' }).length).toBeGreaterThan(0);
    expect(document.body.innerHTML).not.toContain(SECRET);
  });

  it('finds a group’s flows from its card, then opens the flow in the Flows section', async () => {
    render(<Panel start="group" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Read flows' }));

    expect(await screen.findByRole('heading', { name: /in a step \(1\)/ }, slow)).toBeVisible();
    expect(screen.getByText('In Add User to Group, Group ID')).toBeVisible();

    await userEvent.click(screen.getByRole('button', { description: 'Add groups' }));
    const page = await screen.findByTestId('flow-detail-view');
    expect(within(page).getByRole('heading', { name: 'Called by' })).toBeVisible();
    expect(within(page).getByRole('button', { name: 'Starter access' })).toBeVisible();
  });

  it('reads every flow after the Workflows session ended and came back', async () => {
    render(<Panel start="group" />);
    signedIn = false;
    await userEvent.click(await screen.findByRole('button', { name: 'Read flows' }));
    expect(await screen.findByText('Workflows session ended', undefined, slow)).toBeVisible();
    expect(scheduler.getState().expiredSessionTabIds).toEqual([]);

    // The admin signs in, which navigates the tab.
    signedIn = true;
    const [navigated] = (chrome.tabs.onUpdated.addListener as Mock).mock.calls[0];
    navigated(5, { status: 'loading' });
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: /in a step \(1\)/ }, slow)).toBeVisible();
  });
});
