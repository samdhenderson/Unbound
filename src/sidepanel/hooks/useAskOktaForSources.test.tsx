/**
 * Tests for the comparison's rung-4 asker: which rows go to Okta, one side at a
 * time, once each, and only while the surface is on screen and the bar is free.
 */
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useAskOktaForSources, type MembershipSourceSide } from './useAskOktaForSources';
import { ProgressProvider, useProgress } from '../contexts/ProgressContext';
import type { GroupMembership } from '../../shared/types';

const row = (id: string, over: Partial<GroupMembership> = {}): GroupMembership => ({
  group: { id, type: 'OKTA_GROUP', profile: { name: id } },
  membershipType: 'RULE_BASED',
  attribution: 'ambiguous',
  rules: [],
  ...over,
});

/** A side whose run reaches every group. */
const answering = () =>
  vi.fn(async (ids: string[]) => new Map<string, unknown>(ids.map((id) => [id, {}])));

const appGroup = row('00gFAKEapp');
appGroup.group.type = 'APP_GROUP';

const wrapper = ({ children }: { children: ReactNode }) => (
  <ProgressProvider>{children}</ProgressProvider>
);

const renderAsker = (sides: MembershipSourceSide[], enabled = true) =>
  renderHook(
    (props: { enabled: boolean; sides: MembershipSourceSide[] }) => {
      useAskOktaForSources(props.enabled, props.sides);
      return useProgress();
    },
    { wrapper, initialProps: { enabled, sides } },
  );

describe('useAskOktaForSources', () => {
  it('asks only about the rows nothing has settled', async () => {
    const ask = answering();
    renderAsker([
      {
        memberships: [
          row('00gFAKEopen'),
          row('00gFAKEexact', { attribution: 'exact' }),
          row('00gFAKEproven', { provenance: { source: 'okta', rules: [] } }),
          appGroup,
        ],
        ask,
      },
    ]);

    await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    expect(ask).toHaveBeenCalledWith(['00gFAKEopen']);
  });

  it('asks the second side only after the first has answered', async () => {
    let finish: (answers: Map<string, unknown>) => void = () => {};
    const first = vi.fn(() => new Promise<Map<string, unknown>>((resolve) => (finish = resolve)));
    const second = answering();
    renderAsker([
      { memberships: [row('00gFAKEa')], ask: first },
      { memberships: [row('00gFAKEb')], ask: second },
    ]);

    await waitFor(() => expect(first).toHaveBeenCalledTimes(1));
    expect(second).not.toHaveBeenCalled();

    await act(async () => finish(new Map([['00gFAKEa', {}]])));
    await waitFor(() => expect(second).toHaveBeenCalledWith(['00gFAKEb']));
  });

  it('leaves the other side alone once a run is cancelled', async () => {
    // A cancelled run answers for the groups it reached, and here it reached none.
    const first = vi.fn(async () => new Map<string, unknown>());
    const second = answering();
    const { result } = renderAsker([
      { memberships: [row('00gFAKEa')], ask: first },
      { memberships: [row('00gFAKEb')], ask: second },
    ]);
    await waitFor(() => expect(first).toHaveBeenCalledTimes(1));

    // Another operation coming and going re-runs the effect.
    act(() => result.current.startProgress('Export', 'Exporting', 3));
    act(() => result.current.completeProgress());
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it('never asks twice about a row, even after a failed run', async () => {
    const ask = vi.fn().mockRejectedValue(new Error('not connected'));
    const memberships = [row('00gFAKEa')];
    const { rerender } = renderAsker([{ memberships, ask }]);
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));

    await act(async () => rerender({ enabled: true, sides: [{ memberships, ask }] }));
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('asks nothing off screen', async () => {
    const ask = answering();
    const sides = [{ memberships: [row('00gFAKEa')], ask }];
    const { rerender } = renderAsker(sides, false);
    expect(ask).not.toHaveBeenCalled();

    rerender({ enabled: true, sides });
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
  });

  it('waits for another operation to leave the activity bar', async () => {
    const ask = answering();
    const sides = [{ memberships: [row('00gFAKEa')], ask }];
    const { result, rerender } = renderAsker(sides, false);
    act(() => result.current.startProgress('Export', 'Exporting', 3));
    rerender({ enabled: true, sides });
    expect(ask).not.toHaveBeenCalled();

    act(() => result.current.completeProgress());
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
  });
});
