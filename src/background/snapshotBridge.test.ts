/**
 * @module background/snapshotBridge.test
 * @description Unit tests for the scheduler-backed {@link createSchedulerPageRequest}
 * transport, focused on what a walk's page result carries — in particular that the
 * header bag is relayed on both the success and failure arms.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import type { ApiScheduler } from '../shared/scheduler/apiScheduler';
import { createSchedulerPageRequest, syncSnapshot } from './snapshotBridge';
import { ensureRateLimitThreshold } from './rateLimitThreshold';
import { orgSnapshotStore } from '../shared/snapshot/orgSnapshotStore';
import { syncOrg, type WalkOutcome } from '../shared/snapshot/snapshotSync';
import { emptySyncMeta } from '../shared/snapshot/syncMeta';

vi.mock('./rateLimitThreshold', () => ({
  ensureRateLimitThreshold: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../shared/snapshot/snapshotSync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../shared/snapshot/snapshotSync')>()),
  syncOrg: vi.fn().mockResolvedValue([]),
}));

const TAB_ID = 7;
const URL = '/api/v1/groups?limit=200';
const REASON = 'Org inventory sync: groups';

/** An `ApiScheduler` double whose only job is to answer one `scheduleRequest`. */
function schedulerReturning(result: unknown): ApiScheduler {
  return { scheduleRequest: vi.fn().mockResolvedValue(result) } as unknown as ApiScheduler;
}

describe('createSchedulerPageRequest', () => {
  it('routes through the scheduler at low priority with the caller’s reason', async () => {
    const scheduler = schedulerReturning({ success: true, data: [], headers: {} });

    await createSchedulerPageRequest(scheduler, TAB_ID)(URL, REASON);

    expect(scheduler.scheduleRequest).toHaveBeenCalledWith(
      URL,
      'GET',
      undefined,
      TAB_ID,
      'low',
      REASON,
    );
  });

  it('relays the success arm’s headers, which the drift check reads', async () => {
    const scheduler = schedulerReturning({
      success: true,
      data: [{ id: '00gFAKE1' }],
      headers: { 'x-total-count': '9814' },
    });

    await expect(createSchedulerPageRequest(scheduler, TAB_ID)(URL, REASON)).resolves.toEqual({
      success: true,
      data: [{ id: '00gFAKE1' }],
      headers: { 'x-total-count': '9814' },
    });
  });

  it('relays the failure arm’s headers too, so a 429’s reset survives the hop', async () => {
    const scheduler = schedulerReturning({
      success: false,
      error: 'Too many requests',
      data: { errorSummary: 'Too many requests' },
      headers: { 'x-rate-limit-remaining': '0', 'x-rate-limit-reset': '1700000000' },
    });

    await expect(createSchedulerPageRequest(scheduler, TAB_ID)(URL, REASON)).resolves.toEqual({
      success: false,
      error: 'Too many requests',
      data: { errorSummary: 'Too many requests' },
      headers: { 'x-rate-limit-remaining': '0', 'x-rate-limit-reset': '1700000000' },
    });
  });

  it('turns a rejected schedule into a failure result rather than throwing', async () => {
    const scheduler = {
      scheduleRequest: vi.fn().mockRejectedValue(new Error('port closed')),
    } as unknown as ApiScheduler;

    await expect(createSchedulerPageRequest(scheduler, TAB_ID)(URL, REASON)).resolves.toEqual({
      success: false,
      error: 'port closed',
    });
  });
});

/**
 * The rate-limit threshold probe must be armed on `syncSnapshot` itself — the
 * choke point all three trigger routes share — rather than at any one caller, or
 * the alarm and debounce routes run the largest fan-out on the hardcoded default.
 */
describe('syncSnapshot arms the org threshold probe', () => {
  const ORIGIN = 'https://example.okta.com';

  beforeEach(() => {
    vi.mocked(ensureRateLimitThreshold).mockClear().mockResolvedValue(undefined);
    vi.mocked(syncOrg).mockClear().mockResolvedValue([]);
    (chrome.tabs.get as ReturnType<typeof vi.fn>) = vi
      .fn()
      .mockResolvedValue({ id: TAB_ID, url: `${ORIGIN}/admin/groups` });
  });

  it('arms the probe on the path every trigger route shares, not just the message one', async () => {
    const scheduler = schedulerReturning({ success: true, data: [], headers: {} });

    await syncSnapshot(scheduler, ORIGIN, TAB_ID, Date.now(), true);

    expect(ensureRateLimitThreshold).toHaveBeenCalledWith(scheduler, TAB_ID);
  });

  it('does not start the walk until the probe has answered, so a cold org never dispatches on the default', async () => {
    let answer!: () => void;
    vi.mocked(ensureRateLimitThreshold).mockReturnValue(
      new Promise<void>((resolve) => {
        answer = resolve;
      }),
    );
    const scheduler = schedulerReturning({ success: true, data: [], headers: {} });

    const run = syncSnapshot(scheduler, ORIGIN, TAB_ID, Date.now(), true);
    // Let the origin check and the probe call happen; the probe is still open.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ensureRateLimitThreshold).toHaveBeenCalledTimes(1);
    expect(syncOrg).not.toHaveBeenCalled();

    answer();
    await run;
    expect(syncOrg).toHaveBeenCalledTimes(1);
  });

  it('does not arm it for a tab that has navigated off the org', async () => {
    // No walk happens, so there is no traffic to protect — and the tab is no
    // longer evidence of which org would be asked.
    (chrome.tabs.get as ReturnType<typeof vi.fn>) = vi
      .fn()
      .mockResolvedValue({ id: TAB_ID, url: 'https://elsewhere.example.com/' });
    const scheduler = schedulerReturning({ success: true, data: [], headers: {} });

    await expect(syncSnapshot(scheduler, ORIGIN, TAB_ID, Date.now(), true)).rejects.toThrow();
    expect(ensureRateLimitThreshold).not.toHaveBeenCalled();
  });
});

describe('syncSnapshot joining a run in flight', () => {
  const ORIGIN = 'https://example.okta.com';
  const scheduler = schedulerReturning({ success: true, data: [], headers: {} });
  const outcome = (over: Partial<WalkOutcome> = {}): WalkOutcome => ({
    collection: 'rules',
    complete: true,
    written: 1,
    swept: 0,
    ...over,
  });
  let finishFirst: (outcomes: WalkOutcome[]) => void;

  /** Start a run and hold it open, then ask twice more while it is going. */
  async function twoJoiners() {
    const first = syncSnapshot(scheduler, ORIGIN, TAB_ID, 1);
    await vi.waitFor(() => expect(syncOrg).toHaveBeenCalledTimes(1));
    return [
      first,
      syncSnapshot(scheduler, ORIGIN, TAB_ID, 2),
      syncSnapshot(scheduler, ORIGIN, TAB_ID, 3),
    ];
  }

  beforeEach(() => {
    vi.mocked(ensureRateLimitThreshold).mockClear().mockResolvedValue(undefined);
    vi.mocked(syncOrg)
      .mockReset()
      .mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValue([outcome({ written: 2 })]);
    (chrome.tabs.get as ReturnType<typeof vi.fn>) = vi
      .fn()
      .mockResolvedValue({ id: TAB_ID, url: `${ORIGIN}/admin/groups` });
  });

  afterEach(() => vi.restoreAllMocks());

  /** Whether the store says the rules listing is whole once the first run ends. */
  const storedComplete = (complete: boolean) =>
    vi
      .spyOn(orgSnapshotStore, 'getMeta')
      .mockResolvedValue({ ...emptySyncMeta(ORIGIN, 'rules'), complete });

  it('runs once more, shared, when a write overtook the joined run', async () => {
    storedComplete(false);
    const startedAt = Date.now();
    const calls = await twoJoiners();
    finishFirst([outcome()]);
    const [, second, third] = await Promise.all(calls);

    expect(syncOrg).toHaveBeenCalledTimes(2);
    expect(second[0].written).toBe(2);
    expect(third[0].written).toBe(2);
    // Stamped when it ran, so the panel can tell it started after the write.
    expect(vi.mocked(syncOrg).mock.calls[1][0].now).toBeGreaterThanOrEqual(startedAt);
  });

  it('takes the joined run’s answer when nothing overtook it', async () => {
    storedComplete(true);
    const calls = await twoJoiners();
    finishFirst([outcome()]);
    await Promise.all(calls);

    expect(syncOrg).toHaveBeenCalledTimes(1);
  });

  it('does not repeat a run that failed', async () => {
    storedComplete(false);
    const calls = await twoJoiners();
    finishFirst([outcome({ complete: false, error: 'refused' })]);
    await Promise.all(calls);

    expect(syncOrg).toHaveBeenCalledTimes(1);
  });
});
