/**
 * Tests for ApiScheduler's in-flight GET coalescing.
 *
 * Identical GETs that are queued/in-flight at the same time must share a single
 * content-script fetch; mutations (PUT/POST/DELETE) must never be coalesced. The
 * scheduler dispatches via `chrome.tabs.sendMessage` and runs a 50ms processing
 * loop, so tests await the returned promises under real timers.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ApiScheduler } from './apiScheduler';

let scheduler: ApiScheduler;
const sendMessage = vi.fn();

/** Count of actual content-script fetches issued (`makeApiRequest`). */
function apiCallCount(): number {
  return sendMessage.mock.calls.filter((c) => c[1]?.action === 'makeApiRequest').length;
}

beforeEach(() => {
  vi.clearAllMocks();
  (chrome as unknown as { tabs: { sendMessage: typeof sendMessage } }).tabs = {
    sendMessage,
  };
});

afterEach(() => {
  scheduler?.stop();
});

describe('ApiScheduler GET coalescing', () => {
  it('coalesces two concurrent identical GETs into a single fetch', async () => {
    sendMessage.mockResolvedValue({ success: true, data: 'ok' });
    scheduler = new ApiScheduler();

    const [a, b] = await Promise.all([
      scheduler.scheduleRequest('/api/v1/users/me', 'GET', undefined, 1),
      scheduler.scheduleRequest('/api/v1/users/me', 'GET', undefined, 1),
    ]);

    expect(a.data).toBe('ok');
    expect(b.data).toBe('ok');
    expect(apiCallCount()).toBe(1);
    expect(scheduler.getMetrics().coalescedRequests).toBe(1);
  });

  it('does not coalesce distinct endpoints', async () => {
    sendMessage.mockResolvedValue({ success: true, data: 'ok' });
    scheduler = new ApiScheduler();

    await Promise.all([
      scheduler.scheduleRequest('/api/v1/users/u1', 'GET', undefined, 1),
      scheduler.scheduleRequest('/api/v1/users/u2', 'GET', undefined, 1),
    ]);

    expect(apiCallCount()).toBe(2);
  });

  it('does not coalesce non-GET (mutating) requests', async () => {
    sendMessage.mockResolvedValue({ success: true });
    scheduler = new ApiScheduler();

    await Promise.all([
      scheduler.scheduleRequest('/api/v1/groups/g/users/u', 'PUT', undefined, 1),
      scheduler.scheduleRequest('/api/v1/groups/g/users/u', 'PUT', undefined, 1),
    ]);

    expect(apiCallCount()).toBe(2);
  });

  it('rejects every coalesced caller when the shared GET fails', async () => {
    sendMessage.mockRejectedValue(new Error('net down'));
    scheduler = new ApiScheduler({ maxRetries: 0 });

    const results = await Promise.allSettled([
      scheduler.scheduleRequest('/x', 'GET', undefined, 1),
      scheduler.scheduleRequest('/x', 'GET', undefined, 1),
    ]);

    expect(results[0].status).toBe('rejected');
    expect(results[1].status).toBe('rejected');
    expect(apiCallCount()).toBe(1);
  });

  it('does not coalesce identical GET endpoints issued for different tabs', async () => {
    sendMessage.mockResolvedValue({ success: true, data: 'ok' });
    scheduler = new ApiScheduler();

    // Same path, two different Okta tabs (e.g. two orgs): each tab's session
    // must get its own fetch — sharing one response would leak across orgs.
    await Promise.all([
      scheduler.scheduleRequest('/api/v1/users/me', 'GET', undefined, 1),
      scheduler.scheduleRequest('/api/v1/users/me', 'GET', undefined, 2),
    ]);

    expect(apiCallCount()).toBe(2);
    expect(scheduler.getMetrics().coalescedRequests).toBe(0);
    // Each fetch was dispatched to its own tab.
    const tabIds = sendMessage.mock.calls
      .filter((c) => c[1]?.action === 'makeApiRequest')
      .map((c) => c[0]);
    expect(tabIds.sort()).toEqual([1, 2]);
  });

  it('does not coalesce a GET issued after the first already settled', async () => {
    sendMessage.mockResolvedValue({ success: true, data: 'ok' });
    scheduler = new ApiScheduler();

    await scheduler.scheduleRequest('/api/v1/users/me', 'GET', undefined, 1);
    await scheduler.scheduleRequest('/api/v1/users/me', 'GET', undefined, 1);

    // Sequential (not concurrent) — each is its own fetch; coalescing only merges
    // requests that overlap in flight.
    expect(apiCallCount()).toBe(2);
    expect(scheduler.getMetrics().coalescedRequests).toBe(0);
  });

  it('does not answer a GET issued after a write from one sent before it', async () => {
    let status = 'INACTIVE';
    let releaseFirst: () => void = () => {};
    const firstHeld = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let reads = 0;
    sendMessage.mockImplementation(async (_tabId: number, message: { method?: string }) => {
      if (message.method !== 'GET') {
        status = 'ACTIVE';
        return { success: true };
      }
      const seen = status;
      reads += 1;
      if (reads === 1) await firstHeld;
      return { success: true, data: seen };
    });
    scheduler = new ApiScheduler();
    const read = () =>
      scheduler.scheduleRequest('/api/v1/groups/rules?limit=200', 'GET', undefined, 1);

    const before = read();
    await vi.waitFor(() => expect(apiCallCount()).toBe(1));
    await scheduler.scheduleRequest('/api/v1/groups/rules/r/lifecycle/activate', 'POST', {}, 1);
    const after = read();
    releaseFirst();

    expect((await before).data).toBe('INACTIVE');
    expect((await after).data).toBe('ACTIVE');
    expect(scheduler.getMetrics().coalescedRequests).toBe(0);
  });

  it('keeps merging onto the newer GET after the one a write overtook settles', async () => {
    const release: Array<() => void> = [];
    sendMessage.mockImplementation(async (_tabId: number, message: { method?: string }) => {
      if (message.method !== 'GET') return { success: true };
      await new Promise<void>((resolve) => release.push(resolve));
      return { success: true, data: 'ok' };
    });
    scheduler = new ApiScheduler();
    const read = () => scheduler.scheduleRequest('/api/v1/users/me', 'GET', undefined, 1);

    const overtaken = read();
    await vi.waitFor(() => expect(release).toHaveLength(1));
    await scheduler.scheduleRequest('/api/v1/users/u1', 'POST', {}, 1);
    const newer = read();
    await vi.waitFor(() => expect(release).toHaveLength(2));
    release[0]();
    await overtaken;
    const joined = read();
    release[1]();
    await Promise.all([newer, joined]);

    expect(scheduler.getMetrics().coalescedRequests).toBe(1);
  });
});
