/**
 * @module shared/membership/provenance
 * @description Turns Okta's own per-membership answer into the additive `provenance` field a
 * membership carries.
 *
 * @remarks
 * - The user-detail page classifies memberships with a client-side heuristic, because
 *   `GET /api/v1/users/{id}/groups` carries no attribution embed.
 *   `GET /api/v1/groups/{groupId}/users/{userId}/group-rules` returns the rules Okta itself says
 *   manage a membership, per row and on demand. This module joins that answer to the membership.
 * - {@link MemberRuleAttribution} has three states and only two are answers: `rules` gives
 *   provenance naming them, `no-rules` gives provenance with an **empty** list (still an
 *   answer), and `unknown` gives no provenance at all. Collapsing the last two would let a
 *   failed request render as a confident "added directly".
 * - {@link withMembershipProvenance} is additive: it never touches `membershipType`, `rules` or
 *   `attribution`. Okta's answer names rules without describing them, so overwriting the
 *   classifier's evaluable rules with bare references would cost the UI its clause-by-clause
 *   explanation.
 * - An `APP_GROUP` with `no-rules` gets no provenance: its source is the application, so
 *   the absence of a group rule is not a manual add.
 * - Rule names are end-user-controllable Okta data: nothing here is logged.
 */
import { isDeducedAttribution } from '../utils/membershipAnalysis';
import type { GroupMembership, MembershipProvenance } from '../types';
import type { MemberRuleAttribution } from './memberRuleAttribution';

/**
 * Convert Okta's three-state answer into a provenance, or nothing.
 *
 * @param answer - What Okta said about this membership.
 * @returns A {@link MembershipProvenance} for either of the two *answers*, and
 * `undefined` for `unknown`. The absence of an answer is never encoded as an
 * empty one.
 */
export function membershipProvenanceOf(
  answer: MemberRuleAttribution,
): MembershipProvenance | undefined {
  if (answer.state === 'unknown') return undefined;
  return {
    source: 'okta',
    // `no-rules` is an authoritative manual add: an empty list, not a missing one.
    rules: answer.state === 'rules' ? answer.rules.map(({ id, name }) => ({ id, name })) : [],
  };
}

/**
 * Attach Okta's answer to a membership.
 *
 * @param membership - The membership as the classifier produced it.
 * @param answer - What Okta said when asked about this membership.
 * @returns A copy carrying `provenance`, or **the original object** when Okta
 * said nothing, so a silent or failed read cannot leave a membership looking
 * like it was proven.
 */
export function withMembershipProvenance(
  membership: GroupMembership,
  answer: MemberRuleAttribution,
): GroupMembership {
  if (answer.state === 'no-rules' && membership.group.type === 'APP_GROUP') return membership;
  const provenance = membershipProvenanceOf(answer);
  return provenance ? { ...membership, provenance } : membership;
}

/**
 * Whether this membership's source is still open, so Okta should be asked about it.
 * An `APP_GROUP` never is: no group rule feeds it, and Okta has nothing to add.
 *
 * @returns `true` for a deduced or unclassified membership Okta has not answered for.
 */
export function needsOktaAnswer(membership: GroupMembership): boolean {
  return (
    !membership.provenance &&
    membership.group.type !== 'APP_GROUP' &&
    isDeducedAttribution(membership.attribution)
  );
}
