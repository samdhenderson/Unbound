/**
 * Tests for Workflows reads in the scheduler: they are sent as `readWorkflows`, share one
 * bucket, and neither hold the Okta org's requests back nor are held back by them.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { flushAllPending, getRequestLog } from '../requestLog';
import { ApiScheduler } from './apiScheduler';
import { OperationCancelledError } from './cancellation';
import { WORKFLOWS_BUCKET } from './rateLimitDetector';
import { wasNotSent } from './requestResult';

const ORG_TAB = 1;
const WORKFLOWS_TAB = 2;

interface Sent {
  action: string;
  endpoint?: string;
  read?: { kind: string; flowId?: number };
}

let scheduler: ApiScheduler;
const sendMessage = vi.fn<(tabId: number, message: Sent) => Promise<unknown>>();

const soon = () => String(Math.floor(Date.now() / 1000) + 60);
/** Headers in the Okta API's spelling. */
const orgBudget = (remaining: number) => ({
  'x-rate-limit-limit': '100',
  'x-rate-limit-remaining': String(remaining),
  'x-rate-limit-reset': soon(),
});
/** The same three in the Workflows spelling. */
const workflowsBudget = (remaining: number, limit = 6000) => ({
  'x-ratelimit-limit': String(limit),
  'x-ratelimit-remaining': String(remaining),
  'x-ratelimit-reset': soon(),
});

const sentReads = () =>
  sendMessage.mock.calls.filter(([, message]) => message.action === 'readWorkflows');
const readFlow = (flowId: number, planId?: string) =>
  scheduler.scheduleWorkflowsRead(
    { kind: 'flow', flowId },
    { tabId: WORKFLOWS_TAB, priority: 'normal', reason: 'Read flows', planId },
  );
const orgGet = (endpoint: string) =>
  scheduler.scheduleRequest(endpoint, 'GET', undefined, ORG_TAB, 'normal', 'Org read');
const workflowsBucket = () =>
  scheduler.getState().buckets.find(({ bucket }) => bucket === WORKFLOWS_BUCKET);
const settle = () => new Promise((resolve) => setTimeout(resolve, 120));

beforeEach(() => {
  vi.clearAllMocks();
  const session: Record<string, unknown> = {};
  Object.assign(chrome, {
    tabs: { sendMessage },
    storage: {
      session: {
        get: async (keys: string[]) => Object.fromEntries(keys.map((key) => [key, session[key]])),
        set: async (items: Record<string, unknown>) => void Object.assign(session, items),
      },
    },
  });
  sendMessage.mockResolvedValue({ success: true, data: {}, status: 200 });
  scheduler = new ApiScheduler({ maxRetries: 0 });
});

afterEach(() => {
  scheduler.stop();
});

describe('sending', () => {
  it('sends the read itself to the Workflows tab, with no path', async () => {
    await readFlow(101);
    expect(sendMessage).toHaveBeenCalledWith(WORKFLOWS_TAB, {
      action: 'readWorkflows',
      read: { kind: 'flow', flowId: 101 },
    });
  });

  it('shares one request between identical reads and keeps two flows apart', async () => {
    await Promise.all([readFlow(101), readFlow(101), readFlow(102)]);
    expect(sentReads().map(([, message]) => message.read?.flowId)).toEqual([101, 102]);
  });

  it('logs a run as one route, without ids', async () => {
    await flushAllPending();
    await Promise.all([readFlow(101), readFlow(102), readFlow(103)]);
    await flushAllPending();
    await settle();

    const { entries } = await getRequestLog();
    const logged = entries.filter(({ reason }) => reason === 'Read flows');
    expect(logged.reduce((sum, entry) => sum + entry.requestCount, 0)).toBe(3);
    for (const entry of logged) {
      expect(entry.endpoints).toEqual([{ method: 'GET', endpoint: '/app/api/publisher/flo/{id}' }]);
    }
  });

  it('holds every Workflows read to one bucket’s seats', async () => {
    sendMessage.mockReturnValue(new Promise(() => {}));
    for (let flowId = 1; flowId <= 6; flowId++) void readFlow(flowId);
    void scheduler.scheduleWorkflowsRead(
      { kind: 'org' },
      { tabId: WORKFLOWS_TAB, priority: 'normal', reason: 'Read org' },
    );
    await settle();

    expect(sentReads()).toHaveLength(4);
    expect(workflowsBucket()).toMatchObject({ active: 4, queued: 3 });
  });
});

describe('separate budgets', () => {
  it('reads the Workflows headers and keeps them out of the org-wide figure', async () => {
    sendMessage.mockResolvedValue({ success: true, headers: workflowsBudget(5000), status: 200 });
    await readFlow(101);

    expect(workflowsBucket()).toMatchObject({ limit: 6000, remaining: 5000 });
    expect(scheduler.getState().rateLimitInfo).toBeNull();
  });

  it('runs a Workflows read while the org is exhausted, before Workflows reports a limit', async () => {
    sendMessage.mockImplementation(async (_tab, { action }) => ({
      success: true,
      headers: action === 'makeApiRequest' ? orgBudget(0) : {},
    }));
    await orgGet('/api/v1/apps');
    void orgGet('/api/v1/groups').catch(() => {});
    await settle();
    expect(scheduler.getState().status).toBe('cooldown');

    expect((await readFlow(101)).success).toBe(true);
    expect(workflowsBucket()?.gatedUntil).toBeNull();
    expect(sendMessage.mock.calls.filter(([tab]) => tab === ORG_TAB)).toHaveLength(1);
  });

  it('runs an org request while Workflows is exhausted, in a bucket Okta has not reported', async () => {
    sendMessage.mockImplementation(async (_tab, { action }) => ({
      success: true,
      headers: action === 'readWorkflows' ? workflowsBudget(1) : {},
    }));
    await readFlow(101);
    void readFlow(102).catch(() => {});
    await settle();
    expect(sentReads()).toHaveLength(1);
    expect(workflowsBucket()?.gatedUntil).not.toBeNull();

    expect((await orgGet('/api/v1/groups')).success).toBe(true);
  });

  it('does not judge one budget by the other when a quota is unusable', async () => {
    sendMessage.mockImplementation(async (_tab, { action }) => ({
      success: true,
      headers: action === 'makeApiRequest' ? orgBudget(0) : workflowsBudget(0, 0),
    }));
    await orgGet('/api/v1/apps');
    await readFlow(101);
    expect((await readFlow(102)).success).toBe(true);
    expect(workflowsBucket()?.gatedUntil).toBeNull();
  });
});

describe('stopping', () => {
  it('suspends only the Workflows tab when its session ends, and never calls it the Okta one', async () => {
    sendMessage.mockImplementation(async (tab) =>
      tab === WORKFLOWS_TAB ? { success: false, status: 401 } : { success: true },
    );
    const results = await Promise.all([1, 2, 3, 4, 5, 6].map((flowId) => readFlow(flowId)));

    // Panes that wait for the Okta sign-in reload when this list empties.
    expect(scheduler.getState().expiredSessionTabIds).toEqual([]);
    expect(results.filter(wasNotSent).length).toBeGreaterThan(0);
    expect((await orgGet('/api/v1/groups')).success).toBe(true);

    // Still suspended: of two reads sent together, only the probe goes out.
    const sent = sentReads().length;
    const later = await Promise.all([readFlow(7), readFlow(8)]);
    expect(later.map(wasNotSent)).toEqual([false, true]);
    expect(sentReads()).toHaveLength(sent + 1);

    sendMessage.mockResolvedValue({ success: true, data: {}, status: 200 });
    expect((await readFlow(9)).success).toBe(true);
    const back = await Promise.all([readFlow(10), readFlow(11)]);
    expect(back.map(({ success }) => success)).toEqual([true, true]);
  });

  it('drops a cancelled plan’s queued reads and refuses its later ones', async () => {
    scheduler.pause();
    const queued = readFlow(101, 'plan-1');
    expect(scheduler.cancelPlan('plan-1')).toBe(1);

    await expect(queued).rejects.toBeInstanceOf(OperationCancelledError);
    await expect(readFlow(102, 'plan-1')).rejects.toBeInstanceOf(OperationCancelledError);
    expect(sentReads()).toHaveLength(0);
  });

  it('holds a paced run at its cap', async () => {
    scheduler.declarePlan({
      id: 'plan-1',
      name: 'Read flows',
      tabId: WORKFLOWS_TAB,
      legs: [
        {
          endpoint: WORKFLOWS_BUCKET,
          estimate: { kind: 'exact', requests: 5 },
          maxPerMinute: 2,
        },
      ],
    });
    for (let flowId = 1; flowId <= 5; flowId++) void readFlow(flowId, 'plan-1').catch(() => {});
    await settle();
    expect(sentReads()).toHaveLength(2);
  });
});
