/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://example.workflows.okta.com/app/folders" }
 *
 * Tests for the Workflows reads, on a page whose host is a Workflows one. The invariants: the
 * path is built here from ids alone, only the trimmed record comes back, and an answer in any
 * other shape fails rather than reading as empty.
 */
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import type { MessageRequest } from '../shared/types';
import { handleReadWorkflows } from './workflowsRead';

const ORIGIN = 'https://example.workflows.okta.com';
const SECRET = 'fake-client-token';
const fetchMock = globalThis.fetch as unknown as Mock;

const json = (body: unknown, headers: Record<string, string> = {}, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });

const folderRow = {
  id: 12,
  external_id: 'folderFAKE12',
  name: 'Sales',
  code: null,
  path: '10.11',
  hasSubfolders: false,
  owner: 'someone@example.com',
};

const flowRow = {
  id: 101,
  external_id: 'flowFAKE101',
  name: 'Add starter groups',
  description: 'Gives new hires their groups',
  active: true,
  channel_key: 'control',
  channel_method: 'callable',
  client_token: SECRET,
  display: {
    preview: [
      { kernel: false, module: 'okta', name: 'addNewUserToGroup' },
      { kernel: true, module: 'control', name: 'return' },
      { kernel: true, module: 'control', name: 'comment' },
      { kernel: true, module: 'control', name: 'join' },
    ],
    token: SECRET,
  },
  created: '2026-01-01T00:00:00.000Z',
  updated: '2026-02-02T00:00:00.000Z',
  edited: '2026-03-03T00:00:00.000Z',
};

beforeEach(() => {
  fetchMock.mockReset();
});

describe('what is fetched', () => {
  it.each([
    [{ kind: 'org' }, '/app/api/org'],
    [{ kind: 'folders', orgId: 7 }, '/app/api/group?org_id=7'],
    [{ kind: 'folders', orgId: 7, path: '10.11' }, '/app/api/group?org_id=7&path=10.11'],
    [{ kind: 'projects' }, '/app/api/integration-projects'],
    [{ kind: 'projectParts', projectId: 50 }, '/app/api/integration-project/50/subprojects'],
    [{ kind: 'flows', folderId: 12 }, '/app/api/flo?group_id=12'],
    [{ kind: 'flow', flowId: 101 }, '/app/api/publisher/flo/101'],
    [{ kind: 'flowIds' }, '/app/api/org/flostats'],
    [{ kind: 'flowCounts' }, '/app/api/org/flowCounts'],
    [{ kind: 'connections', orgId: 7 }, '/app/api/config?org_id=7'],
  ])('%o is one GET of %s', async (read, path) => {
    fetchMock.mockResolvedValue(json({}));
    await handleReadWorkflows(read);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      ORIGIN + path,
      expect.objectContaining({ method: 'GET', redirect: 'manual', mode: 'same-origin' }),
    );
    expect(fetchMock.mock.calls[0][1]).not.toHaveProperty('body');
  });

  it.each([
    ['a path', '/app/api/flo/101/run'],
    ['an unlisted read', { kind: 'tables' }],
    ['an id with a path in it', { kind: 'flow', flowId: '101/run' }],
    ['a method', { kind: 'flow', flowId: 101, method: 'DELETE' }],
  ])('refuses %s without a request', async (_case, read) => {
    expect((await handleReadWorkflows(read)).success).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('what comes back', () => {
  it('trims a flow to its named fields and never answers client_token', async () => {
    fetchMock.mockResolvedValue(json([flowRow]));
    const result = await handleReadWorkflows({ kind: 'flows', folderId: 12 });

    expect(result.data).toEqual([
      {
        id: 101,
        externalId: 'flowFAKE101',
        name: 'Add starter groups',
        description: 'Gives new hires their groups',
        on: true,
        helper: true,
        connectorType: null,
        folderId: 12,
        cards: [
          { app: 'Okta', name: 'Add User to Group' },
          { app: null, name: 'Return' },
        ],
        createdAt: '2026-01-01T00:00:00.000Z',
        editedAt: '2026-03-03T00:00:00.000Z',
      },
    ]);
    expect(JSON.stringify(result)).not.toContain(SECRET);
    expect(JSON.stringify(result)).not.toContain('client_token');
  });

  it('drops client_token from a flow read too', async () => {
    const card = {
      uuid: 'c1',
      address: 'root:channels:http:okta:1.0.0:readUser',
      client_token: SECRET,
      node: { data: { name: 'Read User' }, model: { config: null, inputs: { data: {} } } },
    };
    fetchMock.mockResolvedValue(
      json({ flo: { client_token: SECRET, methods: [card], orderings: {} }, token: SECRET }),
    );
    const result = await handleReadWorkflows({ kind: 'flow', flowId: 101 });

    expect(result.success).toBe(true);
    expect(JSON.stringify(result)).not.toContain(SECRET);
  });

  it('reads folders, their parents, and an unstated subfolder mark as unknown', async () => {
    const top = { ...folderRow, id: 10, path: null, hasSubfolders: undefined };
    const hidden = { ...folderRow, id: 99, code: 'ORG_FORGE_GROUP' };
    fetchMock.mockResolvedValue(json([top, folderRow, hidden]));
    const result = await handleReadWorkflows({ kind: 'folders', orgId: 7 });

    expect(result.data).toEqual([
      expect.objectContaining({ id: 10, parentPath: [], hasSubfolders: null }),
      {
        id: 12,
        externalId: 'folderFAKE12',
        name: 'Sales',
        parentPath: [10, 11],
        hasSubfolders: false,
        inProject: false,
      },
    ]);
  });

  it('reads older connector projects from the org, and nothing else it holds', async () => {
    const row = { id: 70, external_id: 'projectFAKE70', name: 'Badge maker', code: 'PROJECT' };
    const users = [{ id: 1, email: 'user@example.com' }];
    fetchMock.mockResolvedValue(json({ id: 7, users, projects: [{ ...row, blob: SECRET }] }));
    const result = await handleReadWorkflows({ kind: 'org' });
    expect(result.data).toEqual({
      orgId: 7,
      connectorProjects: [
        {
          id: 70,
          externalId: 'projectFAKE70',
          name: 'Badge maker',
          parentPath: [],
          hasSubfolders: false,
          inProject: true,
        },
      ],
    });
    expect(JSON.stringify(result)).not.toMatch(new RegExp(`${SECRET}|user@example`));
  });

  it('keeps the org when its projects are in another shape', async () => {
    fetchMock.mockResolvedValue(json({ id: 7, projects: [{ id: 70 }] }));
    const { data } = await handleReadWorkflows({ kind: 'org' });
    expect(data).toEqual({ orgId: 7, connectorProjects: null });
  });

  it('reads connector projects and their parts as folders in a project', async () => {
    const project = { ...folderRow, id: 50, code: 'INTEGRATION_PROJECT', path: null };
    fetchMock.mockResolvedValue(json([{ ...project, project: { auth_schema: SECRET } }]));
    const projects = await handleReadWorkflows({ kind: 'projects' });
    expect(projects.data).toEqual([
      expect.objectContaining({ id: 50, parentPath: [], inProject: true }),
    ]);
    expect(JSON.stringify(projects)).not.toContain(SECRET);

    const part = { ...folderRow, id: 51, code: 'CONNECTOR_SUB_PROJECT', path: '50' };
    fetchMock.mockResolvedValue(json([part]));
    const parts = await handleReadWorkflows({ kind: 'projectParts', projectId: 50 });
    expect(parts.data).toEqual([
      expect.objectContaining({ id: 51, parentPath: [50], inProject: true }),
    ]);
  });

  it.each([
    ['connector_action', 'Action', false, []],
    ['connector_child_flo', 'Helper', true, ['Helper Flow']],
    ['connector_new_kind', 'Connector', false, []],
  ])('names a %s flow by its type', async (channel_method, connectorType, helper, names) => {
    const preview = [{ kernel: true, module: 'control', name: 'callable' }];
    fetchMock.mockResolvedValue(json([{ ...flowRow, channel_method, display: { preview } }]));
    const { data } = await handleReadWorkflows({ kind: 'flows', folderId: 51 });
    expect(data).toEqual([
      expect.objectContaining({
        connectorType,
        helper,
        cards: names.map((name) => ({ app: null, name })),
      }),
    ]);
  });

  it.each([
    ['a helper', false, true, 'Helper Flow'],
    ['a flow on a schedule', true, false, 'Scheduled Flow'],
    ['a helper, when the list does not say', undefined, true, 'Helper Flow'],
  ])('reads %s from its start card', async (_case, scheduled, helper, start) => {
    const preview = [
      { kernel: true, module: 'control', name: 'callable' },
      // How the list names the hidden card behind a value from inside an object.
      { kernel: true, module: 'control', name: '' },
    ];
    fetchMock.mockResolvedValue(json([{ ...flowRow, scheduled, display: { preview } }]));
    const { data } = await handleReadWorkflows({ kind: 'flows', folderId: 12 });
    expect(data).toEqual([
      expect.objectContaining({ helper, cards: [{ app: null, name: start }] }),
    ]);
  });

  it.each([
    [{ kind: 'org' }, { id: 7, name: 'Example' }, { orgId: 7, connectorProjects: null }],
    [{ kind: 'flowIds' }, { 101: { runs: 3 }, 102: {} }, [101, 102]],
    [
      { kind: 'flowCounts' },
      { active: 2, inactive: 1, helper: 0, other: 9 },
      { active: 2, inactive: 1, helper: 0 },
    ],
    [
      { kind: 'connections', orgId: 7 },
      [{ id: 55, name: 'Okta main', module: 'okta', auth: { secret: SECRET } }],
      [{ id: 55, name: 'Okta main', app: 'Okta' }],
    ],
  ])('reads %o', async (read, body, expected) => {
    fetchMock.mockResolvedValue(json(body));
    expect((await handleReadWorkflows(read)).data).toEqual(expected);
  });

  it('forwards the rate-limit headers and no other', async () => {
    fetchMock.mockResolvedValue(
      json({ id: 7 }, { 'x-ratelimit-remaining': '5999', 'x-session': SECRET }),
    );
    expect((await handleReadWorkflows({ kind: 'org' })).headers).toEqual({
      'x-ratelimit-remaining': '5999',
    });
  });
});

describe('what fails', () => {
  const FLOWS = { kind: 'flows', folderId: 12 };

  it.each([
    ['a list that is not a list', FLOWS, { flows: [] }],
    ['a list with one row in another shape', FLOWS, [flowRow, { ...flowRow, active: 'yes' }]],
    ['a row that lost its helper mark', FLOWS, [{ ...flowRow, channel_key: undefined }]],
    ['projects that are not a list', { kind: 'projects' }, { projects: [] }],
    ['folders that are not a list', { kind: 'folders', orgId: 7 }, null],
    ['flow ids that are a list', { kind: 'flowIds' }, []],
    ['flow ids that are not numbers', { kind: 'flowIds' }, { error: 'x' }],
    ['a flow with no cards', { kind: 'flow', flowId: 101 }, { flo: {} }],
  ])('%s is unreadable, not empty', async (_case, read, body) => {
    fetchMock.mockResolvedValue(json(body));
    const result = await handleReadWorkflows(read);

    expect(result).toMatchObject({ success: false, status: 200, unreadable: true });
    expect(result.data).toBeUndefined();
  });

  it('an HTML page is unreadable, even with a 200', async () => {
    fetchMock.mockResolvedValue(
      new Response(`<html>${SECRET}</html>`, { headers: { 'content-type': 'text/html' } }),
    );
    const result = await handleReadWorkflows({ kind: 'org' });

    expect(result).toMatchObject({ success: false, unreadable: true });
    expect(JSON.stringify(result)).not.toContain(SECRET);
  });

  it('a redirect is an ended session', async () => {
    fetchMock.mockResolvedValue({ type: 'opaqueredirect', status: 0, ok: false });
    expect(await handleReadWorkflows({ kind: 'org' })).toMatchObject({
      success: false,
      status: 401,
    });
  });

  it('an error answer keeps its status and headers, and none of its body', async () => {
    fetchMock.mockResolvedValue(
      json({ message: SECRET }, { 'x-ratelimit-reset': '1800000000' }, 429),
    );
    const result = await handleReadWorkflows({ kind: 'org' });

    expect(result).toEqual({
      success: false,
      status: 429,
      error: 'Workflows answered 429',
      headers: { 'x-ratelimit-reset': '1800000000' },
    });
  });

  it('no answer carries the no-response status', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    expect(await handleReadWorkflows({ kind: 'org' })).toMatchObject({ success: false, status: 0 });
  });
});

describe('the message router on a Workflows page', () => {
  async function send(request: MessageRequest): Promise<unknown> {
    const addListener = vi.fn();
    vi.resetModules();
    delete window.__oktaUnboundClaim;
    globalThis.chrome = {
      runtime: { id: 'test-extension', onMessage: { addListener }, getURL: (p: string) => p },
    } as unknown as typeof chrome;
    await import('./index');
    return new Promise((resolve) => {
      addListener.mock.calls[0][0](request, { id: 'test-extension' }, resolve);
    });
  }

  it.each<MessageRequest>([
    { action: 'makeApiRequest', endpoint: '/api/v1/users/me' },
    { action: 'makeApiRequest', endpoint: '/app/api/org' },
    { action: 'extractSamlResponse', endpoint: '/app/example/0oaFAKE/sso/saml' },
    { action: 'getGroupInfo' },
    { action: 'getUserInfo' },
    { action: 'getAppInfo' },
    { action: 'getPolicyInfo' },
    { action: 'getOktaOrigin' },
  ])('refuses $action without a request', async (request) => {
    expect(await send(request)).toMatchObject({ success: false, status: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers readWorkflows', async () => {
    fetchMock.mockResolvedValue(json({ id: 7 }));
    expect(await send({ action: 'readWorkflows', read: { kind: 'org' } })).toMatchObject({
      success: true,
      data: { orgId: 7, connectorProjects: null },
    });
  });
});
