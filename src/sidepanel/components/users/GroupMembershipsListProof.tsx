/**
 * @module sidepanel/components/users/GroupMembershipsListProof
 * @description The per-row "Ask Okta" affordance on the user-detail memberships list: one
 * explicit request that converts one deduced classification into Okta's own answer.
 *
 * @remarks
 * - It lives inside the row's disclosure, never on a collapsed row, so the cost is offered to a
 *   reader who has already opened the row they care about.
 * - Everything else on that surface is a client-side deduction, because
 *   `GET /api/v1/users/{id}/groups` carries no attribution embed. This is the UI for
 *   `GET /api/v1/groups/{groupId}/users/{userId}/group-rules`.
 * - The read is one call per membership. The button asks for one row, and
 *   {@link MembershipProofs.proveAll} asks for the rows the caller passes, at most once each per
 *   hook instance, as one tracked operation.
 * - The three outcomes stay three. Okta naming rules and Okta naming none are both answers. Okta
 *   saying nothing (absent embed, malformed body, failed request) renders as no answer at all,
 *   leaving the classifier's line standing, because counting it as "none named" would
 *   manufacture "added directly" out of a failure.
 */
import React, { useCallback, useRef, useState } from 'react';
import { Button } from '../shared';
import { withMembershipProvenance } from '../../../shared/membership/provenance';
import type { MemberRuleAttribution } from '../../../shared/membership/memberRuleAttribution';
import type { GroupMembership } from '../../../shared/types';

/**
 * What has happened to one row's proof request. `unanswered` is one state and not
 * two: a failed request and one Okta answered with nothing are both no answer.
 */
export type MembershipProofOutcome =
  | { status: 'pending' }
  | { status: 'proven'; membership: GroupMembership }
  | { status: 'unanswered' };

/** One row's outcome, with the membership it was asked about. */
interface ProofEntry {
  readonly source: GroupMembership;
  readonly outcome: MembershipProofOutcome;
}

/**
 * The entries with one row settled. An answer for a membership the row no longer
 * shows is dropped, and no answer at all (a cancelled run) goes back to not-asked.
 */
function settleEntry(
  entries: Record<string, ProofEntry>,
  rowKey: string,
  source: GroupMembership,
  answer: MemberRuleAttribution | undefined,
): Record<string, ProofEntry> {
  if (entries[rowKey]?.source !== source) return entries;
  if (!answer) {
    const next = { ...entries };
    delete next[rowKey];
    return next;
  }
  const membership = withMembershipProvenance(source, answer);
  const outcome: MembershipProofOutcome = membership.provenance
    ? { status: 'proven', membership }
    : { status: 'unanswered' };
  return { ...entries, [rowKey]: { source, outcome } };
}

/**
 * The membership a row states: Okta's answer once there is one, else the
 * classifier's own.
 */
export function provenMembership(
  membership: GroupMembership,
  outcome: MembershipProofOutcome | undefined,
): GroupMembership {
  return outcome?.status === 'proven' ? outcome.membership : membership;
}

/** What {@link useMembershipProofs} hands back to the list. */
export interface MembershipProofs {
  /**
   * The outcome for one row, or `undefined` when this membership was never asked
   * about. An answer about an earlier load of the same row does not count.
   */
  outcomeFor: (rowKey: string, membership: GroupMembership) => MembershipProofOutcome | undefined;
  /**
   * Ask Okta about one membership. A row already in flight is not re-sent.
   * `rowKey` identifies the row the answer belongs to, defaulting to the group.
   */
  prove: (membership: GroupMembership, rowKey?: string) => void;
  /**
   * Ask Okta about every membership the panel could not settle itself: the
   * backstop rung of the certainty ladder. Safe to call on every render with the
   * same list: a loaded row is asked about **at most once**, whatever the answer
   * was. Pass only rows that are genuinely unsettled; this rung costs a
   * call per row. Does nothing without a batch resolver.
   */
  proveAll: (memberships: readonly GroupMembership[]) => void;
  /** Whether the surface can prove anything at all (a resolver was supplied). */
  enabled: boolean;
}

/**
 * Per-row proof state for a list of memberships.
 *
 * **The row key is the caller's**, because the two surfaces vary along opposite
 * axes. A memberships list holds one user's many groups, so the group identifies
 * the row. A group's roster holds one group's many users, where every row carries
 * the same group id, so it passes the member's id instead. A `GroupMembership`
 * does not name the member it belongs to, which is why the key is an argument.
 *
 * @param onProve - Asks Okta about one membership, resolving to its three-state
 * answer. Receives the row key alongside it, since a roster's resolver needs the
 * member and the membership cannot supply one. Omitted, the feature is off.
 * @param onProveAll - Asks Okta about several memberships as one tracked
 * operation, resolving to an answer per group id. A group with no entry was not
 * asked. Omitted, `proveAll` does nothing.
 */
export function useMembershipProofs(
  onProve?: (membership: GroupMembership, rowKey: string) => Promise<MemberRuleAttribution>,
  onProveAll?: (
    memberships: readonly GroupMembership[],
  ) => Promise<ReadonlyMap<string, MemberRuleAttribution>>,
): MembershipProofs {
  const [entries, setEntries] = useState<Record<string, ProofEntry>>({});

  const prove = useCallback(
    (membership: GroupMembership, key?: string) => {
      if (!onProve) return;
      const rowKey = key ?? membership.group.id;

      setEntries((current) => ({
        ...current,
        [rowKey]: { source: membership, outcome: { status: 'pending' } },
      }));

      void onProve(membership, rowKey)
        // A rejected request is an absent answer, never a manual add.
        .catch((): MemberRuleAttribution => ({ state: 'unknown' }))
        .then((answer) => {
          setEntries((current) => settleEntry(current, rowKey, membership, answer));
        });
    },
    [onProve],
  );

  /**
   * Rows this instance has already sent, whatever came back. `entries` cannot
   * serve: `unanswered` is terminal and would otherwise be re-asked every render.
   * Keyed by the membership object, so a reload's new classification is asked afresh.
   */
  const asked = useRef<WeakSet<GroupMembership>>(new WeakSet());

  const proveAll = useCallback(
    (memberships: readonly GroupMembership[]) => {
      if (!onProveAll) return;
      const fresh = memberships.filter((m) => !asked.current.has(m));
      if (fresh.length === 0) return;
      for (const membership of fresh) asked.current.add(membership);

      setEntries((current) => {
        const next = { ...current };
        for (const membership of fresh) {
          next[membership.group.id] = { source: membership, outcome: { status: 'pending' } };
        }
        return next;
      });

      void onProveAll(fresh)
        // A rejected run answered for nobody.
        .catch((): ReadonlyMap<string, MemberRuleAttribution> => new Map())
        .then((answers) => {
          setEntries((current) =>
            fresh.reduce(
              (next, membership) =>
                settleEntry(
                  next,
                  membership.group.id,
                  membership,
                  answers.get(membership.group.id),
                ),
              current,
            ),
          );
        });
    },
    [onProveAll],
  );

  const outcomeFor = useCallback(
    (rowKey: string, membership: GroupMembership) => {
      const entry = entries[rowKey];
      if (!entry) return undefined;
      const { source, outcome } = entry;
      const isSubject =
        source === membership || (outcome.status === 'proven' && outcome.membership === membership);
      return isSubject ? outcome : undefined;
    },
    [entries],
  );

  return { outcomeFor, prove, proveAll, enabled: Boolean(onProve) };
}

/** Props for {@link MembershipProofAction}. */
interface MembershipProofActionProps {
  /** The membership this row is about, as the classifier produced it. */
  membership: GroupMembership;
  /** Where this row has got to, or `undefined` before anyone asked. */
  outcome?: MembershipProofOutcome;
  /** Invoked to ask Okta about this membership. */
  onProve: (membership: GroupMembership) => void;
}

/**
 * The row's proof strip: the action before an answer, and an honest "no answer" when
 * Okta said nothing. Once Okta answers, the row's own badge and source line state it,
 * so the hosts stop rendering this.
 */
const MembershipProofAction: React.FC<MembershipProofActionProps> = ({
  membership,
  outcome,
  onProve,
}) => {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-(--sp-inline)">
      <Button
        variant="secondary"
        size="sm"
        icon="shield"
        loading={outcome?.status === 'pending'}
        onClick={() => onProve(membership)}
        title="Ask Okta which rules manage this membership (one API call)"
      >
        Ask Okta
      </Button>
      {outcome?.status === 'unanswered' && (
        // Not an answer about the membership: the row above still stands.
        <span className="text-xs italic text-neutral-500">
          Okta did not answer for this membership. The source above still stands.
        </span>
      )}
    </div>
  );
};

export default MembershipProofAction;
