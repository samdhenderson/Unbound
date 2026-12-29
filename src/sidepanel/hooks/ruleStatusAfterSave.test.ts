/**
 * The status a rule's header shows after a condition save, driven through the real
 * scheduler, write layer, edit run and org-rules source against a fake Okta.
 *
 * A save pauses the rule, writes it and turns it back on, and each write asks the
 * background to list the rules again. That listing uses the URL the panel's own
 * reload uses, so one still in flight must never answer the reload.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ApiScheduler } from '../../shared/scheduler/apiScheduler';
import { runBatch, type RunBatchOptions } from '../../shared/scheduler/runBatch';
import { emptySyncMeta } from '../../shared/snapshot/syncMeta';
import type { SyncMeta } from '../../shared/snapshot/types';
import { resetEntityCache } from '../cache/entityCache';
import { ruleIdentity } from '../components/rules/ruleIdentity';
import { loadOrgRules, resetRuleWriteState } from './fetchGroupRulesRequest';
import { executeRuleEdit, type RuleEditApi } from './ruleEditRun';
import { createRuleWriteOperations } from './useOktaApi/ruleWrites';
import { FAKE_ADMIN, makeFakeCore } from '@/test/factories/coreApi';

vi.mock('../../shared/snapshot/orgSnapshotStore', () => ({
  orgSnapshotStore: { getCollection: vi.fn(async () => []), getMeta: vi.fn(), patchMeta: vi.fn() },
}));
vi.mock('../../shared/undoManager', () => ({ logAction: vi.fn(async () => null) }));
vi.mock('../../shared/storage/auditStore', () => ({
  auditStore: { logOperation: vi.fn(async () => undefined) },
}));

import { orgSnapshotStore } from '../../shared/snapshot/orgSnapshotStore';

const ORIGIN = 'https://example.okta.com';
const TAB = 1;
const RULE_ID = '0prFAKERULE1';
const LISTING = '/api/v1/groups/rules?limit=200';
const LOADED = 'user.department=="Eng"';

let scheduler: ApiScheduler;
/** What Okta holds for the rule right now. */
let status: 'ACTIVE' | 'INACTIVE';
let activation: { success: boolean; status?: number; error?: string };
/** Lets the first listing answer; it reports the status Okta had when it was sent. */
let releaseFirstListing: () => void;
let listings: number;

const rule = () => ({
  id: RULE_ID,
  name: 'Engineering',
  status,
  type: 'group_rule',
  conditions: { expression: { value: LOADED, type: 'urn:okta:expression:1.0' } },
  actions: { assignUserToGroups: { groupIds: ['00gFAKE1'] } },
  created: '2020-01-01T00:00:00.000Z',
  lastUpdated: '2024-01-01T00:00:00.000Z',
});

/** The background's own listing of the rules, as its inventory walk sends it. */
const backgroundListing = () => scheduler.scheduleRequest(LISTING, 'GET', undefined, TAB, 'low');

beforeEach(() => {
  resetEntityCache();
  resetRuleWriteState();
  status = 'ACTIVE';
  activation = { success: true };
  listings = 0;
  const firstListingHeld = new Promise<void>((resolve) => {
    releaseFirstListing = resolve;
  });

  const meta = new Map<string, SyncMeta>();
  vi.mocked(orgSnapshotStore.getMeta).mockImplementation(
    async (collection, origin) => meta.get(collection) ?? emptySyncMeta(origin, collection),
  );
  vi.mocked(orgSnapshotStore.patchMeta).mockImplementation(async (collection, origin, patch) => {
    const next = { ...emptySyncMeta(origin, collection), ...meta.get(collection), ...patch };
    meta.set(collection, next);
    return next;
  });

  const okta = async (_tabId: number, message: { endpoint: string; method: string }) => {
    const { endpoint, method } = message;
    if (endpoint.endsWith('/lifecycle/deactivate')) {
      status = 'INACTIVE';
      return { success: true };
    }
    if (endpoint.endsWith('/lifecycle/activate')) {
      if (activation.success) status = 'ACTIVE';
      return activation;
    }
    if (endpoint === LISTING) {
      const data = [rule()];
      listings += 1;
      if (listings === 1) await firstListingHeld;
      return { success: true, data, headers: {} };
    }
    if (method === 'GET' || method === 'PUT') return { success: true, data: rule(), headers: {} };
    throw new Error(`unexpected request ${method} ${endpoint}`);
  };
  (chrome as unknown as { tabs: unknown }).tabs = { sendMessage: vi.fn(okta) };
  scheduler = new ApiScheduler();
});

afterEach(() => scheduler.stop());

/** Save an edited condition, then reload the rules as the page does once a run settles. */
async function saveThenReload() {
  const core = makeFakeCore({
    targetTabId: TAB,
    makeApiRequest: vi.fn((endpoint: string, options: { method?: string; body?: unknown }) =>
      scheduler.scheduleRequest(endpoint, options.method ?? 'GET', options.body, TAB),
    ) as never,
  });
  const api = {
    ...createRuleWriteOperations(core, ORIGIN),
    getCurrentUser: async () => FAKE_ADMIN,
    runOperation: (
      _name: string,
      items: unknown[],
      task: (item: unknown, index: number) => Promise<unknown>,
      options?: RunBatchOptions<unknown>,
    ) => runBatch(items, task, options),
  } as unknown as RuleEditApi;

  const result = await executeRuleEdit(api, {
    ruleId: RULE_ID,
    expected: { groupIds: ['00gFAKE1'], expression: LOADED },
    next: { expression: `${LOADED} AND user.title=="Lead"` },
  });
  const reload = loadOrgRules(core.makeApiRequest, ORIGIN);
  // The reload is under way before the older listing answers.
  await new Promise((resolve) => setTimeout(resolve, 20));
  releaseFirstListing();
  return { result, header: ruleIdentity((await reload).rules[0]) };
}

describe('the rule header after a condition save', () => {
  it('reads Active once Okta has turned the rule back on', async () => {
    // The pause's re-listing goes out while the rule is paused and is slow to answer.
    let asked = false;
    vi.mocked(chrome.runtime.sendMessage).mockImplementation((async () => {
      if (!asked) {
        asked = true;
        void backgroundListing();
      }
      return { success: true };
    }) as never);

    const { result, header } = await saveThenReload();

    expect(result).toMatchObject({ definition: 'saved', ruleStatus: 'as-before' });
    expect(JSON.stringify(header)).toContain('"Active"');
    expect(JSON.stringify(header)).not.toContain('"Inactive"');
  });

  it('reads Inactive when Okta refused to turn the rule back on', async () => {
    activation = { success: false, status: 403, error: 'refused' };
    vi.mocked(chrome.runtime.sendMessage).mockResolvedValue({ success: true } as never);
    // A listing from before the save, which still saw the rule active.
    void backgroundListing();
    await vi.waitFor(() => expect(listings).toBe(1));

    const { result, header } = await saveThenReload();

    expect(result).toMatchObject({ definition: 'saved', ruleStatus: 'paused' });
    expect(JSON.stringify(header)).toContain('"Inactive"');
    expect(JSON.stringify(header)).not.toContain('"Active"');
  });
});
