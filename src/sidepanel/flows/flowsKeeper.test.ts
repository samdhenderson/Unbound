/**
 * What outlives the panel, and where: driven through the keeper over a fake IndexedDB and a fake
 * session area.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowContent } from '../../shared/workflows/types';
import type { FlowsCatalog } from './flowsStore';
import { flowsKeeper } from './flowsKeeper';
import { SESSION_LIMIT_BYTES, onFlowsCleared } from './stepsCache';

const { fakeDB, tables, control, groups } = await vi.hoisted(async () => {
  const { createFakeIdb } = await import('@/test/factories/idb');
  return {
    ...createFakeIdb({
      primaryKeyOf: (name, value) => {
        const row = value as { origin: string; flowId: number };
        return name === 'lists' ? row.origin : [row.origin, row.flowId];
      },
    }),
    groups: { current: [] as unknown[], host: '' },
  };
});
vi.mock('idb', () => ({ openDB: vi.fn(async () => fakeDB) }));
vi.mock('../../shared/snapshot/orgSnapshotStore', () => ({
  orgSnapshotStore: {
    getCollection: async (_name: string, origin: string) =>
      origin === groups.host ? groups.current : [],
  },
}));

const ORG = 'https://example.workflows.okta.com';
const OTHER = 'https://example-two.workflows.okta.com';
const GROUP = '00gFAKE0000000000001';

let area: Map<string, unknown>;
const originalSession = chrome.storage.session;
const sizeOf = (key: string, value: unknown) => key.length + JSON.stringify(value).length;

beforeEach(() => {
  tables.clear();
  control.failAll = false;
  area = new Map();
  groups.host = 'https://example.okta.com';
  groups.current = [{ id: GROUP, profile: { name: 'Sales team' } }];
  Object.assign(chrome.storage, {
    session: {
      get: async () => Object.fromEntries(area),
      set: async (entries: Record<string, unknown>) => {
        // The real area holds JSON, so a Map or a Date would not survive it.
        for (const [key, value] of Object.entries(entries)) {
          area.set(key, JSON.parse(JSON.stringify(value)));
        }
      },
      remove: async (keys: string | string[]) => {
        for (const key of [keys].flat()) area.delete(key);
      },
      getBytesInUse: async (keys: string[]) =>
        keys.reduce((sum, key) => sum + (area.has(key) ? sizeOf(key, area.get(key)) : 0), 0),
    },
  });
});
afterEach(() => {
  Object.assign(chrome.storage, { session: originalSession });
});

const list = (edits: Record<number, string | null>, readAt = 1000): FlowsCatalog => ({
  folders: new Map([
    [
      1,
      {
        id: 1,
        externalId: 'f1',
        name: 'Onboarding',
        parentPath: [],
        hasSubfolders: false,
        inProject: false,
      },
    ],
  ]),
  flows: new Map(
    Object.entries(edits).map(([id, editedAt]) => [
      Number(id),
      {
        id: Number(id),
        externalId: `w${id}`,
        name: `Flow ${id}`,
        description: 'Ask pat@example.com first',
        on: true,
        helper: false,
        connectorType: null,
        folderId: 1,
        cards: [{ app: null, name: 'Compose' }],
        createdAt: null,
        editedAt,
      },
    ]),
  ),
  connections: new Map([[5, { id: 5, name: 'pat@example.com', app: 'okta' }]]),
  failedFolders: new Map([[1, { code: 'server', status: 503 }]]),
  unlistedFlowIds: [9],
  connectionsFailed: false,
  projectsFailed: false,
  complete: false,
  readAt,
});

const steps = (flowId: number, text: string): FlowContent => ({
  flowId,
  steps: [
    {
      key: 'a',
      name: 'Compose',
      app: null,
      connectionId: 5,
      returns: [],
      fields: [
        { key: 'f', label: 'Typed label', rowName: 'Typed label', value: { kind: 'text', text } },
      ],
    },
  ],
  order: [{ stepKey: 'a', branches: [] }],
});

const quitChrome = () => area.clear();

async function keepTwo(keeper = flowsKeeper(ORG, 'https://example.okta.com')) {
  const catalog = list({ 1: 'T1', 2: 'T1' });
  await keeper.keepList(catalog, []);
  await keeper.keepSteps([
    { content: steps(1, `for the Sales team, ${GROUP}`), under: catalog },
    { content: steps(2, 'quarterly forecast'), under: catalog },
  ]);
  return { keeper, catalog };
}

describe('flowsKeeper', () => {
  it('brings everything back when only the panel closed', async () => {
    const { catalog } = await keepTwo();
    const kept = await flowsKeeper(ORG, 'https://example.okta.com').restore();
    expect(kept?.catalog).toEqual(catalog);
    expect(kept?.contents.get(2)).toEqual(steps(2, 'quarterly forecast'));
    expect(kept?.mentions.size).toBe(0);
  });

  it('brings back the list and the groups mentioned after Chrome quit', async () => {
    const { keeper } = await keepTwo();
    quitChrome();
    const kept = await keeper.restore();
    expect(kept?.catalog.flows.get(1)?.name).toBe('Flow 1');
    expect(kept?.catalog.namesOnly).toBe(true);
    expect(kept?.contents.size).toBe(0);
    expect([...(kept?.mentions.keys() ?? [])]).toEqual([1]);
    expect(kept?.mentions.get(1)?.groups).toEqual([
      { groupId: GROUP, name: null, steps: [{ place: '1', card: 'Compose' }] },
      { groupId: GROUP, name: 'Sales team', steps: [{ place: '1', card: 'Compose' }] },
    ]);
  });

  it('writes no typed text, description or connection name to disk', async () => {
    await keepTwo();
    const disk = JSON.stringify([...tables.values()].map((table) => [...table]));
    expect(disk).toContain('Flow 1');
    for (const typed of ['forecast', 'for the', 'Typed label', 'pat@example.com', 'first']) {
      expect(disk).not.toContain(typed);
    }
  });

  it('drops what it kept for a flow that was edited', async () => {
    const { keeper } = await keepTwo();
    await keeper.keepList(list({ 1: 'T2', 2: 'T1' }, 2000), [1]);
    const kept = await keeper.restore();
    expect([...(kept?.contents.keys() ?? [])]).toEqual([2]);
    quitChrome();
    expect((await keeper.restore())?.mentions.size).toBe(0);
  });

  it('does not trust steps whose edit date the list has moved past', async () => {
    const { keeper } = await keepTwo();
    // A panel in another window reloaded the list without knowing these steps were kept.
    await keeper.keepList(list({ 1: 'T2', 2: null }, 2000), []);
    const kept = await keeper.restore();
    expect(kept?.contents.size).toBe(0);
    expect(kept?.mentions.size).toBe(0);
  });

  it('keeps each org apart, and clears only the one asked for', async () => {
    const { keeper } = await keepTwo();
    const other = flowsKeeper(OTHER, 'https://example-two.okta.com');
    expect(await other.restore()).toBeNull();
    groups.host = 'https://example-two-admin.okta.com';
    await keepTwo(other);
    expect(await keeper.clear()).toBe(true);
    expect(await keeper.restore()).toBeNull();
    quitChrome();
    expect(await keeper.restore()).toBeNull();
    expect((await other.restore())?.mentions.size).toBe(1);
  });

  it('keeps what fits, with room left over and another org making way', async () => {
    area.set('rateLimitThreshold:x', { minRemaining: 5 });
    await keepTwo(flowsKeeper(OTHER, 'https://example-two.okta.com'));
    const keeper = flowsKeeper(ORG, 'https://example.okta.com');
    const catalog = list({ 1: 'T1', 2: 'T1' });
    await keeper.keepList(catalog, []);
    await keeper.keepSteps([
      { content: steps(1, 'x'.repeat(SESSION_LIMIT_BYTES)), under: catalog },
      { content: steps(2, 'small'), under: catalog },
    ]);
    expect([...((await keeper.restore())?.contents.keys() ?? [])]).toEqual([2]);
    expect(area.has('rateLimitThreshold:x')).toBe(true);
    expect([...area.keys()].some((key) => key.includes('example-two'))).toBe(false);
  });

  it('reads a record in another shape as nothing kept', async () => {
    const { keeper } = await keepTwo();
    for (const [key, value] of area) area.set(key, { ...(value as object), version: 0 });
    for (const table of tables.values()) {
      for (const [key, row] of table) {
        table.set(key, { ...(row as object), list: { version: 0 }, mentions: 'x' });
      }
    }
    expect(await keeper.restore()).toBeNull();
  });

  it('writes back nothing another window read before a clear, and keeps again after it', async () => {
    const { keeper, catalog } = await keepTwo();
    const elsewhere = flowsKeeper(ORG, 'https://example.okta.com');
    await elsewhere.restore();
    await keeper.clear();
    const [[markKey, mark]] = [...area].filter(([key]) => key.startsWith('flows-cleared:'));

    // It has not heard yet, and what it hands over on hearing was read before the clear too.
    const handOver = () =>
      elsewhere.keepSteps([{ content: steps(1, `late ${GROUP}`), under: catalog }]);
    await handOver();
    await elsewhere.keepList(catalog, []);
    const forget = vi.fn(() => void handOver());
    elsewhere.clearedElsewhere(OTHER, String(mark), forget);
    expect(forget).not.toHaveBeenCalled();
    elsewhere.clearedElsewhere(ORG, String(mark), forget);
    expect(await elsewhere.restore()).toBeNull();
    expect(forget).toHaveBeenCalledOnce();
    expect([...area.keys()]).toEqual([markKey]);
    expect([...tables.values()].every((table) => table.size === 0)).toBe(true);

    await elsewhere.keepList(catalog, []);
    expect((await keeper.restore())?.catalog.flows.size).toBe(2);
  });

  it('does not take its own clear for news', async () => {
    const { keeper } = await keepTwo();
    await keeper.clear();
    const mark = [...area].find(([key]) => key.startsWith('flows-cleared:'))?.[1];
    const forget = vi.fn();
    keeper.clearedElsewhere(ORG, String(mark), forget);
    expect(forget).not.toHaveBeenCalled();
  });

  it('drops mentions of flows a whole list no longer has', async () => {
    const { keeper } = await keepTwo();
    await keeper.keepList(list({ 2: 'T1' }, 2000), []);
    expect(JSON.stringify([...tables.values()].map((t) => [...t]))).toContain(GROUP);
    await keeper.keepList({ ...list({ 2: 'T1' }, 3000), complete: true }, []);
    expect(JSON.stringify([...tables.values()].map((t) => [...t]))).not.toContain(GROUP);
  });

  it("finds groups filed under the org's other host", async () => {
    groups.host = 'https://example-admin.okta.com';
    const { keeper } = await keepTwo();
    quitChrome();
    expect((await keeper.restore())?.mentions.size).toBe(1);
  });

  it('counts a replaced flow once', async () => {
    const keeper = flowsKeeper(ORG, 'https://example.okta.com');
    const catalog = list({ 1: 'T1' });
    const big = { content: steps(1, 'x'.repeat(SESSION_LIMIT_BYTES * 0.6)), under: catalog };
    await keeper.keepList(catalog, []);
    await keeper.keepSteps([big]);
    await keeper.keepSteps([{ ...big, content: steps(1, 'y'.repeat(SESSION_LIMIT_BYTES * 0.6)) }]);
    expect(JSON.stringify((await keeper.restore())?.contents.get(1))).toContain('yyy');
  });

  it('says so when a clear did not reach the disk', async () => {
    const { keeper } = await keepTwo();
    control.failAll = true;
    expect(await keeper.clear()).toBe(false);
  });
});

it('hears a clear from another window, and nothing else', () => {
  const original = chrome.storage.onChanged;
  const listeners = new Set<(changed: object, area: string) => void>();
  Object.assign(chrome.storage, {
    onChanged: {
      addListener: (listener: () => void) => listeners.add(listener),
      removeListener: (listener: () => void) => listeners.delete(listener),
    },
  });
  const heard = vi.fn();
  const stop = onFlowsCleared(heard);
  const [tell] = listeners;
  tell({ [`flows-cleared:${ORG}`]: { newValue: 'm1' } }, 'local');
  tell({ [`flows:${ORG}:1`]: { newValue: 'm1' } }, 'session');
  tell({ [`flows-cleared:${ORG}`]: { newValue: 'm2' } }, 'session');
  expect(heard).toHaveBeenCalledExactlyOnceWith(ORG, 'm2');
  stop();
  expect(listeners.size).toBe(0);
  Object.assign(chrome.storage, { onChanged: original });
});
