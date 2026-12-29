/**
 * Tests for the Workflows reader, through the real `useOktaApi` with the background's answers
 * scripted. What a run reports, and what it leaves unreported, is the contract.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { FlowContent, WorkflowsRead } from '../../shared/workflows/types';
import { readFailureOf, type ReadFailure } from '../../shared/readFailure';
import type { WorkflowsReader } from './flowsStore';
import { useWorkflowsReader } from './useWorkflowsReader';

const TAB = 9;
type FlowRead = Extract<WorkflowsRead, { kind: 'flow' }>;
interface Message {
  action: string;
  read: FlowRead;
  planId?: string;
  [key: string]: unknown;
}

const answer = vi.fn<(message: Message) => Promise<unknown>>();
const plans: Message[] = [];

const content = (flowId: number): FlowContent => ({ flowId, steps: [], order: [] });
const reads = (...ids: number[]): FlowRead[] => ids.map((flowId) => ({ kind: 'flow', flowId }));

function reader(tabId: number | null = TAB): WorkflowsReader {
  return renderHook(() => useWorkflowsReader(tabId)).result.current;
}

/** Run `readMany` and collect what it reported, by flow id. */
async function run(ids: number[], tabId: number | null = TAB, signal?: AbortController['signal']) {
  const reported = new Map<number, 'read' | ReadFailure['code']>();
  const api = reader(tabId);
  let cancelled = false;
  await act(async () => {
    ({ cancelled } = await api.readMany<'flow'>(
      'Read flows',
      reads(...ids),
      (read, result) => {
        reported.set(read.flowId, result.ok ? 'read' : result.failure.code);
      },
      signal,
    ));
  });
  return { reported: Object.fromEntries(reported), cancelled };
}

const failureOf = (work: Promise<unknown>) => work.then(() => null, readFailureOf);

beforeEach(() => {
  answer.mockReset();
  answer.mockImplementation(async ({ read }) => ({ success: true, data: content(read.flowId) }));
  plans.length = 0;
  globalThis.chrome = {
    runtime: {
      sendMessage: (message: Message) => {
        if (message.action !== 'updateOperationPlan') return answer(message);
        plans.push(message);
        return Promise.resolve({ success: true });
      },
    },
  } as unknown as typeof chrome;
});

describe('read', () => {
  it('asks the background for one read on the Workflows tab', async () => {
    await expect(
      reader().read({ kind: 'flow', flowId: 101 }, { reason: 'Open flow' }),
    ).resolves.toEqual(content(101));
    expect(answer).toHaveBeenCalledWith({
      action: 'scheduleWorkflowsRead',
      read: { kind: 'flow', flowId: 101 },
      tabId: TAB,
      reason: 'Open flow',
      planId: undefined,
    });
  });

  it.each<[string, unknown, ReadFailure]>([
    ['an unknown shape', { success: false, status: 200, unreadable: true }, { code: 'unreadable' }],
    [
      'a record that fails its check',
      { success: true, data: { flowId: 1 } },
      { code: 'unreadable' },
    ],
    ['an ended session', { success: false, status: 401 }, { code: 'session-expired' }],
    ['a refusal', { success: false, status: 403 }, { code: 'forbidden' }],
    ['no response', { success: false, status: 0 }, { code: 'transport' }],
    ['a stop', { success: false, cancelled: true }, { code: 'cancelled' }],
  ])('throws a typed error for %s', async (_case, result, expected) => {
    answer.mockResolvedValue(result);
    const read = reader().read({ kind: 'flow', flowId: 1 }, { reason: 'Open flow' });
    expect(await failureOf(read)).toEqual(expected);
  });

  it('says there is no tab without sending anything', async () => {
    const read = reader(null).read({ kind: 'org' }, { reason: 'List flows' });
    expect(await failureOf(read)).toEqual({ code: 'no-tab' });
    expect(answer).not.toHaveBeenCalled();
  });
});

describe('readMany', () => {
  it('declares one paced plan on the Workflows tab and files every read under it', async () => {
    const { reported } = await run([1, 2, 3]);

    expect(reported).toEqual({ 1: 'read', 2: 'read', 3: 'read' });
    const [declared] = plans;
    expect(declared).toMatchObject({
      op: 'declare',
      name: 'Read flows',
      tabId: TAB,
      legs: [{ endpoint: '/app/api', estimate: { kind: 'exact', requests: 3 } }],
    });
    const { maxPerMinute } = (declared.legs as { maxPerMinute: number }[])[0];
    expect(maxPerMinute).toBeGreaterThan(0);
    expect(maxPerMinute).toBeLessThanOrEqual(1_200);
    expect(answer.mock.calls.map(([message]) => message.planId)).toEqual(
      Array(3).fill(declared.planId),
    );
  });

  it('carries on past a read that failed', async () => {
    answer.mockImplementation(async ({ read }) =>
      read.flowId === 2
        ? { success: false, status: 500 }
        : { success: true, data: content(read.flowId) },
    );
    const { reported, cancelled } = await run([1, 2, 3, 4, 5, 6]);

    expect(reported).toEqual({
      1: 'read',
      2: 'server',
      3: 'read',
      4: 'read',
      5: 'read',
      6: 'read',
    });
    expect(cancelled).toBe(false);
  });

  it('stops when the session ends, and leaves what was never sent unreported', async () => {
    answer.mockImplementation(async ({ read }) =>
      read.flowId === 1
        ? { success: false, status: 401 }
        : { success: false, status: 401, notSent: true },
    );
    const { reported, cancelled } = await run([1, 2, 3, 4, 5, 6, 7, 8]);

    expect(reported).toEqual({ 1: 'session-expired' });
    expect(cancelled).toBe(false);
    expect(answer.mock.calls.length).toBeLessThan(8);
  });

  it('reports the ended session once when nothing could be sent', async () => {
    answer.mockResolvedValue({ success: false, status: 401, notSent: true });
    expect((await run([1, 2, 3])).reported).toEqual({ 1: 'session-expired' });
  });

  it('sends the first read alone, so a sign-in the scheduler has not seen yet does not stop the run', async () => {
    // What the scheduler does with a suspended tab: one probe at a time until one succeeds.
    let suspended = true;
    let out = 0;
    answer.mockImplementation(async ({ read }) => {
      if (suspended && out > 0) return { success: false, status: 401, notSent: true };
      out += 1;
      await Promise.resolve();
      out -= 1;
      suspended = false;
      return { success: true, data: content(read.flowId) };
    });
    expect((await run([1, 2, 3, 4, 5])).reported).toEqual({
      1: 'read',
      2: 'read',
      3: 'read',
      4: 'read',
      5: 'read',
    });
  });

  it('leaves a cancelled read unreported and says the run was cancelled', async () => {
    answer.mockImplementation(async ({ read }) =>
      read.flowId <= 2
        ? { success: true, data: content(read.flowId) }
        : { success: false, cancelled: true },
    );
    const { reported, cancelled } = await run([1, 2, 3, 4, 5, 6, 7, 8, 9]);

    expect(reported).toEqual({ 1: 'read', 2: 'read' });
    expect(cancelled).toBe(true);
    expect(answer.mock.calls.length).toBeLessThan(9);
  });

  it('sends no more once its caller stops it, and drops what it had queued', async () => {
    const stop = new AbortController();
    answer.mockImplementation(async ({ read }) => {
      if (read.flowId === 2) stop.abort();
      return { success: true, data: content(read.flowId) };
    });
    const { cancelled } = await run([1, 2, 3, 4, 5, 6, 7, 8], TAB, stop.signal);

    expect(answer.mock.calls.map(([{ read }]) => read.flowId)).toEqual([1, 2]);
    expect(cancelled).toBe(true);
    expect(plans.map(({ op }) => op)).toEqual(['declare', 'cancel', 'complete']);
  });

  it('starts nothing when it was stopped before it began', async () => {
    const stop = new AbortController();
    stop.abort();
    expect(await run([1, 2], TAB, stop.signal)).toEqual({ reported: {}, cancelled: true });
    expect(answer).not.toHaveBeenCalled();
    expect(plans).toEqual([]);
  });

  it('starts nothing for an empty list', async () => {
    expect(await run([])).toEqual({ reported: {}, cancelled: false });
    expect(plans).toEqual([]);
  });
});
