/**
 * The Flows store, driven through the provider with a fake reader and fake tabs.
 */
import { StrictMode, type ReactNode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReadFailure } from '../../shared/readFailure';
import { OktaRequestError } from '../../shared/scheduler/requestResult';
import type {
  FlowContent,
  WorkflowsFlow,
  WorkflowsFolder,
  WorkflowsRead,
} from '../../shared/workflows/types';
import { FlowsProvider } from './FlowsProvider';
import { useFlowsStore, type WorkflowsReader } from './flowsStore';

const { findWorkflowsTab, readers } = vi.hoisted(() => ({
  findWorkflowsTab: vi.fn(),
  readers: { current: null as unknown },
}));
vi.mock('../../shared/utils/oktaTabs', async (importActual) => ({
  ...(await importActual<typeof import('../../shared/utils/oktaTabs')>()),
  findWorkflowsTab,
}));
vi.mock('./useWorkflowsReader', () => ({ useWorkflowsReader: () => readers.current }));

const ORG = 'https://example.okta.com';
const OTHER_ORG = 'https://example-two.okta.com';
const WORKFLOWS = 'https://example.workflows.okta.com';

const folder = (
  id: number,
  parentPath: number[] = [],
  hasSubfolders: boolean | null = false,
): WorkflowsFolder => ({
  id,
  externalId: `f${id}`,
  name: `Folder ${id}`,
  parentPath,
  hasSubfolders,
  inProject: false,
});

const flow = (id: number, folderId: number, editedAt: string | null = 'T1'): WorkflowsFlow => ({
  id,
  externalId: `w${id}`,
  name: `Flow ${id}`,
  description: null,
  on: true,
  helper: false,
  connectorType: null,
  folderId,
  cards: [],
  createdAt: null,
  editedAt,
});

/** What the fake org holds. Tests change it between reads. */
let org: {
  top: WorkflowsFolder[];
  projects: WorkflowsFolder[];
  parts: Record<number, WorkflowsFolder[]>;
  children: Record<string, WorkflowsFolder[]>;
  flows: Record<number, WorkflowsFlow[]>;
  flowIds: number[];
  /** The older builder's, as the org itself lists them. */
  connectorProjects: WorkflowsFolder[] | null;
  /** Where a flow says it is kept. */
  folderOf: Record<number, FlowContent['folder']>;
};
/** Reads that fail, by `keyOf`. */
let failures: Map<string, ReadFailure>;
let sent: string[];
/** When set, `readMany` waits here before its first read, or before the one `gateAt` names. */
let gate: Promise<void> | null;
let gateAt: string | null;
let cancelNext: boolean;

const keyOf = (read: WorkflowsRead): string => {
  if (read.kind === 'folders') return `folders:${read.path ?? ''}`;
  if (read.kind === 'projectParts') return `parts:${read.projectId}`;
  if (read.kind === 'flows') return `flows:${read.folderId}`;
  if (read.kind === 'flow') return `flow:${read.flowId}`;
  return read.kind;
};

function answer(read: WorkflowsRead): unknown {
  switch (read.kind) {
    case 'org':
      return { orgId: 7, connectorProjects: org.connectorProjects };
    case 'folders':
      return read.path === undefined ? org.top : (org.children[read.path] ?? []);
    case 'projects':
      return org.projects;
    case 'projectParts':
      return org.parts[read.projectId] ?? [];
    case 'flows':
      return org.flows[read.folderId] ?? [];
    case 'flow':
      return {
        flowId: read.flowId,
        steps: [],
        order: [],
        ...(org.folderOf[read.flowId] && { folder: org.folderOf[read.flowId] }),
      };
    case 'flowIds':
      return org.flowIds;
    case 'connections':
      return [{ id: 1, name: 'Main', app: null }];
    default:
      throw new Error(`unexpected read ${read.kind}`);
  }
}

const STATUS: Partial<Record<ReadFailure['code'], number>> = {
  'session-expired': 401,
  server: 500,
};

const fakeReader = {
  read: async (read: WorkflowsRead) => {
    sent.push(keyOf(read));
    const failure = failures.get(keyOf(read));
    if (failure) throw new OktaRequestError(STATUS[failure.code], 'fake');
    return answer(read);
  },
  readMany: async (
    _name: string,
    reads: WorkflowsRead[],
    onSettled: (read: WorkflowsRead, result: unknown) => void,
    signal?: AbortController['signal'],
  ) => {
    const cancelled = cancelNext;
    cancelNext = false;
    // One read at a time, as the real one stops between reads.
    for (const [index, read] of reads.entries()) {
      if (gate && (gateAt === null ? index === 0 : keyOf(read) === gateAt)) await gate;
      if (signal?.aborted) return { cancelled: true };
      // A cancelled run lands its first read and reports the rest cancelled.
      if (cancelled && index > 0) {
        onSettled(read, { ok: false, failure: { code: 'cancelled' } });
        continue;
      }
      sent.push(keyOf(read));
      const failure = failures.get(keyOf(read));
      onSettled(read, failure ? { ok: false, failure } : { ok: true, data: answer(read) });
    }
    return { cancelled };
  },
};

type Listener = (...args: unknown[]) => void;
const listeners = {
  updated: new Set<Listener>(),
  activated: new Set<Listener>(),
  removed: new Set<Listener>(),
  replaced: new Set<Listener>(),
};
const eventOf = (set: Set<Listener>) => ({
  addListener: (listener: Listener) => set.add(listener),
  removeListener: (listener: Listener) => set.delete(listener),
});
const createTab = vi.fn(async () => ({}));
const updateTab = vi.fn(async () => ({}));
const getTab = vi.fn();
const reloadTab = vi.fn(async () => {});
const originalChrome = globalThis.chrome;

const onShowFlows = vi.fn();
let renders: number;

function mount(oktaOrigin: string | null = ORG) {
  const view = { oktaOrigin };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <StrictMode>
      <FlowsProvider oktaOrigin={view.oktaOrigin} targetTabId={1} onShowFlows={onShowFlows}>
        {children}
      </FlowsProvider>
    </StrictMode>
  );
  const hook = renderHook(
    () => {
      renders += 1;
      return useFlowsStore();
    },
    { wrapper },
  );
  return {
    ...hook,
    moveTo: async (next: string | null) => {
      view.oktaOrigin = next;
      await act(async () => hook.rerender());
    },
  };
}

async function mountReady() {
  const view = mount();
  await waitFor(() => expect(view.result.current.tab.status).toBe('ready'));
  return view;
}

async function mountListed() {
  const view = await mountReady();
  await act(() => view.result.current.loadList());
  return view;
}

type View = Awaited<ReturnType<typeof mountReady>>;
const catalogOf = (view: View) => {
  const { list } = view.result.current;
  if (list.status !== 'ready') throw new Error(`list is ${list.status}`);
  return list.catalog;
};

const workflowsTab = (id: number) => ({ id, windowId: 1, url: `${WORKFLOWS}/app` });
const tabUpdated = (id: number, change: object) =>
  act(async () => listeners.updated.forEach((listener) => listener(id, change)));

function openGate(at: string | null = null) {
  gateAt = at;
  let release = () => {};
  gate = new Promise((resolve) => {
    release = resolve;
  });
  return () => {
    gate = null;
    release();
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  org = {
    top: [folder(1, [], null), folder(2)],
    projects: [],
    parts: {},
    children: { '1': [folder(3, [1], true)], '1.3': [folder(4, [1, 3])] },
    flows: { 1: [flow(10, 1)], 2: [flow(20, 2)], 3: [], 4: [flow(40, 4)] },
    flowIds: [10, 20, 40],
    connectorProjects: [],
    folderOf: {},
  };
  failures = new Map();
  sent = [];
  gate = null;
  gateAt = null;
  cancelNext = false;
  renders = 0;
  readers.current = fakeReader as unknown as WorkflowsReader;
  findWorkflowsTab.mockResolvedValue(workflowsTab(5));
  getTab.mockResolvedValue(workflowsTab(5));
  Object.values(listeners).forEach((set) => set.clear());
  globalThis.chrome = {
    tabs: {
      create: createTab,
      update: updateTab,
      get: getTab,
      reload: reloadTab,
      onUpdated: eventOf(listeners.updated),
      onActivated: eventOf(listeners.activated),
      onRemoved: eventOf(listeners.removed),
      onReplaced: eventOf(listeners.replaced),
    },
  } as unknown as typeof chrome;
});

afterEach(() => {
  // Before the fake goes: unmounting removes its listeners.
  cleanup();
  globalThis.chrome = originalChrome;
});

describe('listing', () => {
  it('reads nothing until asked', async () => {
    const view = await mountReady();
    expect(view.result.current.list).toEqual({ status: 'idle' });
    expect(sent).toEqual([]);
  });

  it('walks every level, skips a folder known to have no subfolders, and reads flow ids last', async () => {
    const view = await mountListed();
    expect(sent).toEqual([
      'org',
      'folders:',
      'projects',
      'flows:1',
      'folders:1',
      'flows:2',
      'flows:3',
      'folders:1.3',
      'flows:4',
      'connections',
      'flowIds',
    ]);
    const catalog = catalogOf(view);
    expect([...catalog.folders.keys()]).toEqual([1, 2, 3, 4]);
    expect([...catalog.flows.keys()]).toEqual([10, 20, 40]);
    expect(catalog.unlistedFlowIds).toEqual([]);
    expect(catalog.complete).toBe(true);
  });

  it('keeps one copy of a folder and a flow listed twice', async () => {
    org.children['1.3'] = [folder(4, [1, 3]), folder(2)];
    org.flows[4] = [flow(40, 4), flow(20, 4)];
    const view = await mountListed();
    expect(catalogOf(view).flows.get(20)?.folderId).toBe(2);
    expect(sent.filter((key) => key === 'flows:2')).toHaveLength(1);
  });

  describe('connector projects', () => {
    beforeEach(() => {
      org.projects = [{ ...folder(50, [], true), inProject: true }];
      org.parts = { 50: [{ ...folder(51, [50], null), inProject: true }] };
      org.flows[51] = [flow(60, 51)];
      org.flowIds = [10, 20, 40, 60];
    });

    it('lists a connector flow with its project, never asking for either as a folder', async () => {
      const catalog = catalogOf(await mountListed());
      expect(catalog.flows.get(60)?.folderId).toBe(51);
      expect(catalog.folders.get(51)?.parentPath).toEqual([50]);
      expect(catalog).toMatchObject({ complete: true, projectsFailed: false });
      expect(sent).toEqual(expect.arrayContaining(['parts:50', 'parts:51']));
      expect(sent).not.toContain('folders:50');
    });

    it('keeps the folders and counts the rest as unlisted when projects do not load', async () => {
      failures.set('projects', { code: 'server', status: 500 });
      expect(catalogOf(await mountListed())).toMatchObject({
        projectsFailed: true,
        unlistedFlowIds: [60],
        complete: false,
      });
    });

    it('is still complete without projects when the org-wide ids all have a folder', async () => {
      failures.set('projects', { code: 'server', status: 500 });
      org.flowIds = [10, 20, 40];
      expect(catalogOf(await mountListed()).complete).toBe(true);
    });
  });

  describe('flows no folder or project lists', () => {
    const connectorFlow = (id: number, folderId: number) => ({
      ...flow(id, folderId),
      connectorType: 'Action',
    });

    it('lists an older connector project by name when the org names it', async () => {
      org.connectorProjects = [{ ...folder(70, [], false), name: 'Badge maker', inProject: true }];
      org.flowIds = [10, 20, 40, 71];
      org.flows[70] = [connectorFlow(71, 70)];
      const catalog = catalogOf(await mountListed());
      expect(catalog.folders.get(70)).toMatchObject({ name: 'Badge maker', inProject: true });
      expect(catalog).toMatchObject({ complete: true, unlistedFlowIds: [] });
      expect(sent.filter((key) => key.startsWith('flow:'))).toEqual([]);
      expect(sent).not.toContain('parts:70');
    });

    it('finds their project from one of them, and lists it whole', async () => {
      org.connectorProjects = null;
      org.flowIds = [10, 20, 40, 71, 72, 73];
      org.flows[70] = [71, 72, 73].map((id) => connectorFlow(id, 70));
      org.folderOf = Object.fromEntries(
        [71, 72, 73].map((id) => [id, { id: 70, name: null, parentPath: [] }]),
      );
      const catalog = catalogOf(await mountListed());
      expect(catalog).toMatchObject({ complete: true, unlistedFlowIds: [] });
      expect(catalog.folders.get(70)).toMatchObject({
        name: 'Connector project (name not read)',
        inProject: true,
      });
      expect(sent.filter((key) => key === 'flows:70')).toHaveLength(1);
    });

    it('calls it a connector project only when it holds a connector flow', async () => {
      org.flowIds = [10, 20, 40, 71];
      org.flows[70] = [flow(71, 70)];
      org.folderOf = { 71: { id: 70, name: 'Badges', parentPath: [] } };
      const catalog = catalogOf(await mountListed());
      expect(catalog.folders.get(70)).toMatchObject({ name: 'Badges', inProject: false });
    });

    it('leaves a flow that leads nowhere as missing, and stops asking after 20', async () => {
      const gone = Array.from({ length: 60 }, (_, at) => 100 + at);
      org.flowIds = [10, 20, 40, ...gone];
      const catalog = catalogOf(await mountListed());
      expect(catalog).toMatchObject({ complete: false, unlistedFlowIds: gone });
      expect(sent.filter((key) => key.startsWith('flow:'))).toHaveLength(20);
    });

    it('keeps a found folder under the parent that did not load', async () => {
      org.flowIds = [10, 20, 40, 71];
      org.flows[70] = [flow(71, 70)];
      org.folderOf = { 71: { id: 70, name: 'Badges', parentPath: [1] } };
      failures.set('folders:1', { code: 'server', status: 500 });
      const catalog = catalogOf(await mountListed());
      expect(catalog.folders.get(70)?.parentPath).toEqual([1]);
    });

    it('names a project it found but could not list', async () => {
      org.flowIds = [10, 20, 40, 71];
      org.folderOf = { 71: { id: 70, name: 'Badges', parentPath: [] } };
      failures.set('flows:70', { code: 'server', status: 500 });
      const catalog = catalogOf(await mountListed());
      expect(catalog.failedFolders.has(70)).toBe(true);
      expect(catalog).toMatchObject({ complete: false, unlistedFlowIds: [71] });
    });
  });

  it('names a failed folder and is not complete', async () => {
    failures.set('folders:1', { code: 'server', status: 500 });
    const view = await mountListed();
    const catalog = catalogOf(view);
    expect(catalog.failedFolders.get(1)).toEqual({ code: 'server', status: 500 });
    expect(catalog.unlistedFlowIds).toEqual([40]);
    expect(catalog.complete).toBe(false);
  });

  it.each([
    ['holds one no folder listed', [10, 20, 40, 99], [99]],
    ['lacks one a folder listed', [10, 20], []],
  ])('is not complete when the org-wide list %s', async (_name, flowIds, unlisted) => {
    org.flowIds = flowIds;
    const view = await mountListed();
    expect(catalogOf(view)).toMatchObject({ unlistedFlowIds: unlisted, complete: false });
  });

  it('withholds the unlisted ids when the org-wide list does not load', async () => {
    failures.set('flowIds', { code: 'server', status: 500 });
    failures.set('connections', { code: 'server', status: 500 });
    const view = await mountListed();
    expect(catalogOf(view)).toMatchObject({
      unlistedFlowIds: null,
      connectionsFailed: true,
      complete: false,
    });
  });

  it('gives no catalog for a cancelled walk', async () => {
    const view = await mountReady();
    cancelNext = true;
    await act(() => view.result.current.loadList());
    expect(view.result.current.list).toEqual({ status: 'failed', failure: { code: 'cancelled' } });
  });

  it('gives no catalog for a signed-out walk, and says so until the tab navigates', async () => {
    const view = await mountReady();
    failures.set('flows:2', { code: 'session-expired' });
    await act(() => view.result.current.loadList());
    expect(view.result.current.list).toEqual({
      status: 'failed',
      failure: { code: 'session-expired' },
    });
    expect(view.result.current.tab).toEqual({ status: 'signed-out', tabId: 5 });

    await tabUpdated(6, { status: 'loading' });
    expect(view.result.current.tab.status).toBe('signed-out');
    await tabUpdated(5, { status: 'loading' });
    expect(view.result.current.tab.status).toBe('ready');
  });

  it('lets two callers share one walk', async () => {
    const view = await mountReady();
    await act(async () => {
      await Promise.all([view.result.current.loadList(), view.result.current.loadList()]);
    });
    expect(sent.filter((key) => key === 'org')).toHaveLength(1);
  });
});

describe('reloading', () => {
  it('drops steps whose flow moved, has no edit time, or is gone', async () => {
    org.flows[2] = [flow(20, 2), flow(21, 2, null), flow(22, 2)];
    org.flowIds = [10, 20, 21, 22, 40];
    const view = await mountListed();
    await act(() => view.result.current.readAll());
    expect(view.result.current.contents.size).toBe(5);

    org.flows[2] = [flow(20, 2, 'T2'), flow(21, 2, null)];
    org.flowIds = [10, 20, 21, 40];
    await act(() => view.result.current.loadList());
    expect([...view.result.current.contents.keys()]).toEqual([10, 40]);
  });

  it('keeps the old list and says why when the reload fails', async () => {
    const view = await mountListed();
    const before = catalogOf(view);
    failures.set('org', { code: 'server', status: 500 });
    await act(() => view.result.current.loadList());
    expect(view.result.current.list).toEqual({
      status: 'ready',
      catalog: before,
      refreshing: false,
      refreshFailure: { code: 'server', status: 500 },
    });
  });

  it('says a reload could not start once the tab has gone', async () => {
    const view = await mountListed();
    findWorkflowsTab.mockResolvedValue(null);
    await act(async () => listeners.removed.forEach((listener) => listener(5)));
    await act(() => view.result.current.loadList());
    expect(view.result.current.list).toMatchObject({
      status: 'ready',
      refreshFailure: { code: 'no-tab' },
    });
  });

  it('drops steps that land after a reload moved their edit time', async () => {
    const view = await mountListed();
    const release = openGate();
    let reading: Promise<void> = Promise.resolve();
    act(() => {
      reading = view.result.current.readFlows([10, 20]);
    });
    gate = null;
    org.flows[1] = [flow(10, 1, 'T2')];
    await act(() => view.result.current.loadList());
    await act(async () => {
      release();
      await reading;
    });
    expect([...view.result.current.contents.keys()]).toEqual([20]);
  });
});

describe('reading steps', () => {
  it('lists first when nothing is listed', async () => {
    const view = await mountReady();
    await act(() => view.result.current.readAll());
    expect([...view.result.current.contents.keys()]).toEqual([10, 20, 40]);
    expect(view.result.current.readingAll).toBeNull();
  });

  it('leaves off flows unread until asked for, and retries one that failed', async () => {
    const off = (id: number) => ({ ...flow(id, 2), on: false });
    org.flows[2] = [off(20), off(21)];
    org.flowIds = [10, 20, 21, 40];
    const view = await mountListed();
    failures.set('flow:21', { code: 'server', status: 500 });
    await act(() => view.result.current.readFlows([21]));
    failures.clear();
    sent = [];
    await act(() => view.result.current.readAll());
    expect(sent).toEqual(['flow:10', 'flow:21', 'flow:40']);

    sent = [];
    await act(() => view.result.current.readAll({ includeOff: true }));
    expect(sent).toEqual(['flow:20']);
  });

  it('stops when that list is cancelled', async () => {
    const view = await mountReady();
    cancelNext = true;
    await act(() => view.result.current.readAll());
    expect(sent.some((key) => key.startsWith('flow:'))).toBe(false);
  });

  it('skips what is read and tries failed ones again', async () => {
    const view = await mountListed();
    failures.set('flow:20', { code: 'server', status: 500 });
    await act(() => view.result.current.readFlows([10, 20]));
    expect(view.result.current.contents.get(20)?.status).toBe('failed');

    failures.clear();
    sent = [];
    await act(() => view.result.current.readAll());
    expect(sent).toEqual(['flow:20', 'flow:40']);
    expect(view.result.current.contents.get(20)?.status).toBe('read');
  });

  it('leaves the rest unread when cancelled', async () => {
    const view = await mountListed();
    cancelNext = true;
    await act(() => view.result.current.readAll());
    expect([...view.result.current.contents.keys()]).toEqual([10]);
    expect(view.result.current.readingAll).toBeNull();
  });

  it('joins a read already going instead of sending it twice', async () => {
    const view = await mountListed();
    sent = [];
    const release = openGate();
    await act(async () => {
      const first = view.result.current.readFlows([10]);
      const second = view.result.current.readFlows([10, 20]);
      const all = view.result.current.readAll();
      const again = view.result.current.readAll();
      release();
      await first;
      await second;
      await all;
      await again;
    });
    expect([...sent].sort()).toEqual(['flow:10', 'flow:20', 'flow:40']);
  });

  it('shows 800 landing reads in a handful of renders', async () => {
    org.flows[2] = Array.from({ length: 800 }, (_, index) => flow(1000 + index, 2));
    const view = await mountListed();
    // Each read lands in its own task, so React cannot batch them by itself.
    readers.current = {
      ...fakeReader,
      readMany: async (
        _name: string,
        reads: WorkflowsRead[],
        onSettled: (read: WorkflowsRead, result: unknown) => void,
      ) => {
        for (const read of reads) {
          await Promise.resolve();
          onSettled(read, { ok: true, data: answer(read) });
        }
        return { cancelled: false };
      },
    };
    view.rerender();
    renders = 0;
    await act(() => view.result.current.readAll());
    expect(view.result.current.contents.size).toBe(802);
    expect(renders).toBeLessThan(40);
  });
});

describe('the Workflows tab', () => {
  it('is unsupported on an org whose Workflows address is untested', () => {
    const view = mount('https://example.oktapreview.com');
    expect(view.result.current.tab).toEqual({ status: 'unsupported' });
    act(() => view.result.current.openWorkflows());
    expect(createTab).not.toHaveBeenCalled();
  });

  it('opens one when there is none, and brings an open one forward', async () => {
    findWorkflowsTab.mockResolvedValue(null);
    const view = mount();
    act(() => view.result.current.openWorkflows());
    expect(createTab).toHaveBeenCalledWith({ url: WORKFLOWS });

    findWorkflowsTab.mockResolvedValue(workflowsTab(5));
    await tabUpdated(5, { status: 'complete' });
    expect(view.result.current.tab).toEqual({ status: 'ready', tabId: 5, origin: WORKFLOWS });
    act(() => view.result.current.openWorkflows());
    expect(updateTab).toHaveBeenCalledWith(5, { active: true });
    expect(createTab).toHaveBeenCalledTimes(1);
  });

  it('stays on the tab in use when a second one comes forward', async () => {
    const view = await mountReady();
    findWorkflowsTab.mockResolvedValue(workflowsTab(6));
    await act(async () => listeners.activated.forEach((listener) => listener({ tabId: 6 })));
    expect(view.result.current.tab).toMatchObject({ tabId: 5 });

    getTab.mockRejectedValue(new Error('No tab'));
    await act(async () => listeners.removed.forEach((listener) => listener(5)));
    expect(view.result.current.tab).toMatchObject({ tabId: 6 });
  });

  it('wakes a sleeping tab once, waits for it to load, then reads', async () => {
    const view = await mountReady();
    expect(reloadTab).not.toHaveBeenCalled();

    getTab.mockResolvedValue({ ...workflowsTab(5), active: false, discarded: true });
    let listing: Promise<void> = Promise.resolve();
    await act(async () => {
      listing = view.result.current.loadList();
    });
    expect(reloadTab).toHaveBeenCalledExactlyOnceWith(5);
    expect(sent).toEqual([]);

    getTab.mockResolvedValue(workflowsTab(5));
    failures.set('org', { code: 'session-expired' });
    await tabUpdated(5, { status: 'loading' });
    await tabUpdated(5, { status: 'complete' });
    await act(() => listing);
    // The reload was the panel's, so the 401 that follows it still counts.
    expect(sent).toEqual(['org']);
    expect(view.result.current.tab.status).toBe('signed-out');
    expect(reloadTab).toHaveBeenCalledTimes(1);
  });

  it('removes its listeners on unmount', async () => {
    const view = await mountReady();
    expect(listeners.updated.size).toBe(1);
    view.unmount();
    expect(Object.values(listeners).map((set) => set.size)).toEqual([0, 0, 0, 0]);
  });

  it('sends no more and drops what lands after its tab closed', async () => {
    const view = await mountListed();
    sent = [];
    const release = openGate('flow:20');
    let reading: Promise<void> = Promise.resolve();
    act(() => {
      reading = view.result.current.readAll();
    });
    expect(view.result.current.readingAll).toEqual({ done: 0, total: 3 });

    findWorkflowsTab.mockResolvedValue(null);
    await act(async () => listeners.removed.forEach((listener) => listener(5)));
    expect(view.result.current.readingAll).toBeNull();
    await act(async () => {
      release();
      await reading;
    });
    expect(sent).toEqual(['flow:10']);
    // What landed before the tab closed stays.
    expect([...view.result.current.contents.keys()]).toEqual([10]);
    expect(view.result.current.list.status).toBe('ready');
  });
});

it('drops the answer of a read that was out when its tab closed', async () => {
  const view = await mountListed();
  readers.current = {
    ...fakeReader,
    readMany: async (
      _name: string,
      reads: WorkflowsRead[],
      onSettled: (read: WorkflowsRead, result: unknown) => void,
    ) => {
      await gate;
      onSettled(reads[0], { ok: true, data: answer(reads[0]) });
      return { cancelled: true };
    },
  };
  view.rerender();
  const release = openGate();
  let reading: Promise<void> = Promise.resolve();
  await act(async () => {
    reading = view.result.current.readAll();
  });
  findWorkflowsTab.mockResolvedValue(null);
  await act(async () => listeners.removed.forEach((listener) => listener(5)));
  await act(async () => {
    release();
    await reading;
  });
  expect(view.result.current.contents.size).toBe(0);
});

describe('the org', () => {
  it('starts over on another org and drops what the old one still sends', async () => {
    const view = await mountListed();
    act(() => {
      view.result.current.startGroupLookup();
      view.result.current.openFlow(10);
    });
    sent = [];
    const release = openGate('flow:20');
    let reading: Promise<void> = Promise.resolve();
    act(() => {
      reading = view.result.current.readAll();
    });
    await view.moveTo(OTHER_ORG);
    await act(async () => {
      release();
      await reading;
    });
    expect(sent).toEqual(['flow:10']);
    expect(view.result.current).toMatchObject({
      list: { status: 'idle' },
      readingAll: null,
      groupLookup: false,
      requestedFlowId: null,
    });
    expect(view.result.current.contents.size).toBe(0);
  });

  it('stops a list part-way through a level of folders', async () => {
    const view = await mountReady();
    const release = openGate('flows:2');
    let listing: Promise<void> = Promise.resolve();
    await act(async () => {
      listing = view.result.current.loadList();
    });
    const before = [...sent];
    expect(before).toContain('flows:1');
    await view.moveTo(OTHER_ORG);
    await act(async () => {
      release();
      await listing;
    });
    expect(sent).toEqual(before);
    expect(view.result.current.list.status).toBe('idle');
  });

  it('keeps what was read while the connection is lost, and drops it for another org', async () => {
    const view = await mountListed();
    await act(() => view.result.current.readAll());
    await view.moveTo(null);
    await view.moveTo(ORG);
    expect(view.result.current.list.status).toBe('ready');
    expect([...view.result.current.contents.keys()]).toEqual([10, 20, 40]);

    await view.moveTo(null);
    await view.moveTo(OTHER_ORG);
    expect(view.result.current.list.status).toBe('idle');
    expect(view.result.current.contents.size).toBe(0);
  });

  it('keeps everything between the admin and plain hosts of one org', async () => {
    const view = await mountListed();
    await view.moveTo('https://example-admin.okta.com');
    expect(view.result.current.list.status).toBe('ready');
  });

  it('keeps a lookup started before the org is known', async () => {
    const view = mount(null);
    expect(view.result.current.tab).toEqual({ status: 'none' });
    act(() => view.result.current.startGroupLookup());
    await view.moveTo(ORG);
    expect(view.result.current.groupLookup).toBe(true);
  });
});

it('shows the Flows section on the flow asked for', async () => {
  const view = await mountReady();
  act(() => view.result.current.openFlow(10));
  expect(onShowFlows).toHaveBeenCalledTimes(1);
  expect(view.result.current.requestedFlowId).toBe(10);
  act(() => view.result.current.clearRequestedFlow());
  expect(view.result.current.requestedFlowId).toBeNull();
});
