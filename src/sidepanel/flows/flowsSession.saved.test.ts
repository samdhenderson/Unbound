/**
 * How a session starts from what was kept, what it hands over to keep, and what a clear forgets.
 */
import { describe, expect, it, vi } from 'vitest';
import type { FlowContent, WorkflowsRead } from '../../shared/workflows/types';
import { CATALOG } from '../components/flows/flowsListFixtures';
import type { FlowsKeeper, RestoredFlows } from './flowsKeeper';
import { FlowsSession } from './flowsSession';
import type { WorkflowsReader } from './flowsStore';
import type { SavedMentions } from './savedFlowsSchema';

const steps = (flowId: number): FlowContent => ({ flowId, steps: [], order: [] });
const mention = (flowId: number): SavedMentions => ({
  flowId,
  editedAt: CATALOG.flows.get(flowId)?.editedAt ?? null,
  listReadAt: CATALOG.readAt,
  readAt: 1,
  groups: [],
});

const keeperWith = (kept: RestoredFlows | null) => ({
  restore: vi.fn(async () => kept),
  keepList: vi.fn(async () => {}),
  keepSteps: vi.fn(async () => {}),
  clear: vi.fn(async () => true),
  clearedElsewhere: vi.fn(),
});
const start = (keeper: FlowsKeeper) => {
  const session = new FlowsSession();
  const asked: number[] = [];
  const reader = {
    read: vi.fn(),
    readMany: async (
      _name: string,
      reads: WorkflowsRead[],
      onSettled: (read: WorkflowsRead, result: unknown) => void,
    ) => {
      for (const read of reads) {
        if (read.kind !== 'flow') continue;
        asked.push(read.flowId);
        onSettled(read, { ok: true, data: steps(read.flowId) });
      }
      return { cancelled: false };
    },
  } as unknown as WorkflowsReader;
  session.connect({
    tabId: 1,
    reader,
    visit: () => 0,
    onSignedOut: () => {},
    onAnswered: () => {},
  });
  session.keepWith(keeper);
  return { session, asked, reader };
};

const kept = (): RestoredFlows => ({
  catalog: CATALOG,
  contents: new Map([[101, steps(101)]]),
  mentions: new Map([[102, mention(102)]]),
});

describe('a session with something kept', () => {
  it('starts from it, and reads only the flows it lacks', async () => {
    const { session, asked, reader } = start(keeperWith(kept()));
    expect(session.getState().list).toEqual({ status: 'idle', restoring: true });
    // Asked before the restore lands, so it waits for it and does not list again.
    await session.readAll({ includeOff: true });
    expect(session.getState().list).toMatchObject({ status: 'ready', catalog: CATALOG });
    expect(reader.read).not.toHaveBeenCalled();
    expect(asked).not.toContain(101);
    expect(asked).toContain(102);
  });

  it('hands each new read over once, and drops the saved mention it replaces', async () => {
    const keeper = keeperWith(kept());
    const { session } = start(keeper);
    await session.readFlows([101, 102]);
    expect(keeper.keepSteps).toHaveBeenCalledExactlyOnceWith([
      { content: steps(102), under: CATALOG },
    ]);
    expect(session.getState().savedMentions.size).toBe(0);
  });

  it('forgets everything on a clear', async () => {
    const keeper = keeperWith(kept());
    const { session } = start(keeper);
    await expect(session.clearSaved()).resolves.toBe(true);
    expect(keeper.clear).toHaveBeenCalledOnce();
    expect(session.getState()).toMatchObject({ list: { status: 'idle' }, contents: new Map() });
  });
});

it('offers a load when nothing was kept, or when it could not be read', async () => {
  const { session } = start({
    ...keeperWith(null),
    restore: async () => {
      throw new Error('fake');
    },
  });
  await vi.waitFor(() => expect(session.getState().list).toEqual({ status: 'idle' }));
});
