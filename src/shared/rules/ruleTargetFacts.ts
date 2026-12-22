/**
 * @module shared/rules/ruleTargetFacts
 * @description What Okta does when a group rule's target groups change, as typed constants,
 * so copy branches on a fact rather than on a sentence.
 *
 * @remarks
 * - Every member answers one question the edit, merge and move flows have to state to the
 *   admin before they write.
 * - Where the question has two possible answers, both sentences live in the code, and the
 *   one shown is chosen by the constant. Flipping a constant is the whole change once a fact
 *   is verified; no sentence moves.
 * - Each fact names its source: Okta's documentation, or a check in a live org.
 * - Both copy variants stay in the code behind every flag, so a result that contradicts a
 *   source is a one-value change.
 *
 * @see docs/claims.md
 */

/**
 * The facts the rule-target flows rest on. `readonly` and `as const` so a flow
 * can narrow on a value, and so no caller can flip one at runtime.
 */
export const RULE_TARGET_FACTS = {
  /**
   * Removing group G from a rule's targets leaves the people the rule already
   * added to G in G. **`false`:** Okta takes them out when the rule is
   * reactivated.
   *
   * Documented by Okta: "If a group is removed from the THEN Assign to list,
   * User memberships will be removed by the Group Rule once activated."
   * (support.okta.com, "Okta group rule limitations and restrictions", read
   * 2026-10-01). Confirmed in a live org on 2026-12-22: the member left about a second
   * after the rule was reactivated. Picks consequence copy (b) "are removed" over (a) "stay".
   */
  removalKeepsMembers: false,
  /**
   * Deleting a rule with `removeUsers` omitted keeps the people it added in
   * their groups.
   *
   * Documented by Okta: `removeUsers` on `DELETE /api/v1/groups/rules/{ruleId}` is a
   * Boolean that defaults to `false`, "If set to true, removes users from groups
   * assigned by this rule" (okta-management-openapi-spec). Confirmed in a live org on
   * 2026-12-22: a deleted rule's member stayed in the group. Picks the retire copy.
   */
  deleteKeepsMembers: true,
  /**
   * Okta refuses a second rule with an existing rule's name, so a rename can
   * collide.
   *
   * Confirmed by the owner in a live org on 2026-12-06, along with Okta comparing
   * names without regard to case. Gates the `name-taken`
   * check in `planTargetEdit`: when `false`, a duplicate name is not a block.
   */
  namesAreUnique: true,
} as const;

/** The type of {@link RULE_TARGET_FACTS}, for a story or test that varies one. */
export type RuleTargetFacts = { readonly [K in keyof typeof RULE_TARGET_FACTS]: boolean };

/**
 * The consequence line for a group being **removed** from a rule's targets. It carries no group
 * name: every surface that shows it already names the group beside it.
 *
 * @param facts - The facts to branch on; defaults to {@link RULE_TARGET_FACTS}.
 * @returns Variant (a) when removal keeps members, variant (b) when it does not.
 */
export function removalConsequence(facts: RuleTargetFacts = RULE_TARGET_FACTS): string {
  return facts.removalKeepsMembers
    ? 'People this rule added stay in the group.'
    : 'People this rule added are removed once the rule is active.';
}

/**
 * The consequence line for a group being **added** to a rule's targets.
 *
 * @param staysInactive - The rule is and stays inactive, so the save itself adds no one.
 */
export function additionConsequence(staysInactive = false): string {
  return staysInactive
    ? 'Everyone this rule matches is added once the rule is active.'
    : 'Everyone this rule matches is added.';
}

/**
 * The members sentence for a merge that retires one rule into a kept one.
 *
 * @param retiredName - The retired rule's name (or a joined list of names).
 * @param keptName - The kept rule's name.
 * @param facts - The facts to branch on; defaults to {@link RULE_TARGET_FACTS}.
 * @returns The keep-members variant or the remove-members variant.
 */
export function retireConsequence(
  retiredName: string,
  keptName: string,
  facts: RuleTargetFacts = RULE_TARGET_FACTS,
): string {
  return facts.deleteKeepsMembers
    ? `People ${retiredName} added stay in their groups; ${keptName} now adds them.`
    : `People ${retiredName} added are removed from their groups; ${keptName} adds them again.`;
}
