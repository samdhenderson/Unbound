/**
 * @module sidepanel/hooks/useAskOktaForSources
 * @description Asks Okta about the memberships the panel could not settle, for a surface that
 * shows more than one user's list. Rung 4 of the certainty ladder in `docs/claims.md`.
 */
import { useEffect, useRef, useState } from 'react';
import { needsOktaAnswer } from '../../shared/membership/provenance';
import { useProgressOptional } from '../contexts/ProgressContext';
import type { GroupMembership } from '../../shared/types';

/** One user's list, and how to ask about it. */
export interface MembershipSourceSide {
  readonly memberships: GroupMembership[] | undefined;
  /**
   * Asks about these groups, records the answers and returns them by group id. A
   * cancelled run has no entry for a group it never reached. Absent, the side is skipped.
   */
  readonly ask?: (groupIds: string[]) => Promise<ReadonlyMap<string, unknown>>;
}

/**
 * Ask about each side's open memberships, one side at a time and each row once. The
 * activity bar holds one operation, so a run waits until the bar is free. Cancelling a
 * run also drops the rows still waiting on the other side.
 *
 * @param enabled - Whether the surface is on screen.
 */
export function useAskOktaForSources(
  enabled: boolean,
  sides: readonly MembershipSourceSide[],
): void {
  const barIsBusy = useProgressOptional()?.progress.isLoading ?? false;
  const [isAsking, setIsAsking] = useState(false);
  const asked = useRef<WeakSet<GroupMembership>>(new WeakSet());

  useEffect(() => {
    if (!enabled || barIsBusy || isAsking) return;
    for (const { memberships, ask } of sides) {
      const open = ask
        ? (memberships ?? []).filter((m) => needsOktaAnswer(m) && !asked.current.has(m))
        : [];
      if (!ask || open.length === 0) continue;
      for (const membership of open) asked.current.add(membership);
      setIsAsking(true);
      void ask(open.map((m) => m.group.id))
        .then((answers) => {
          if (answers.size === open.length) return;
          for (const side of sides) for (const m of side.memberships ?? []) asked.current.add(m);
        })
        // A rejected run answered for nobody: the rows keep their own classification.
        .catch(() => undefined)
        .finally(() => setIsAsking(false));
      return;
    }
  }, [enabled, barIsBusy, isAsking, sides]);
}
