/**
 * @module sidepanel/components/groups/detail/useGroupSelectionActions.settle.test
 * @description What the group page hears when a ticked-rows run ends: once per outcome.
 */
import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { VerbApi, VerbOutcome } from '../../../selection/verbs/types';

const run = vi.hoisted(() => ({ stage: 'idle', outcome: null as unknown, start: vi.fn() }));
vi.mock('../../selection/run/useVerbRun', () => ({ useVerbRun: () => ({ ...run }) }));

import { useGroupSelectionActions } from './useGroupSelectionActions';

const GROUP = { id: '00gFAKEgroup00001', name: 'Engineering' };
const outcome = (): VerbOutcome => ({ status: 'done', summary: 'Done.' });

describe('useGroupSelectionActions, when a run ends', () => {
  it('reports each outcome once, though onDone changes identity on every render', () => {
    const heard = vi.fn();
    const { rerender } = renderHook(() =>
      useGroupSelectionActions({
        group: GROUP,
        api: {} as VerbApi,
        roster: [],
        enabled: true,
        onDone: () => heard(),
      }),
    );
    expect(heard).not.toHaveBeenCalled();

    run.stage = 'results';
    run.outcome = outcome();
    rerender();
    rerender();
    expect(heard).toHaveBeenCalledTimes(1);

    run.outcome = outcome();
    rerender();
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
