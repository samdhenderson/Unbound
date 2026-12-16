/**
 * @module sidepanel/components/rules/builder/ruleBuilderIdentity
 * @description Turns the builder rung's subject into the header's identity descriptor. The
 * builder edits one rule's condition, or a new rule's.
 *
 * @remarks
 * - For an existing rule, the header describes that rule exactly as {@link ruleIdentity}
 *   does: status, id and counts. The descriptor is keyed apart from the detail rung, so the
 *   header crossfades on the push. A **Draft** trait shows while a draft differs from what Okta
 *   holds, and a Broken rule keeps its own notice.
 * - A new rule has no Okta facts to state, so its header names it as new, with the same trait
 *   once anything is written.
 * - Pure: no JSX, no `oktaOrigin`, and no `link`, because Okta has no per-rule route.
 *
 * @see docs/page-shell.md
 */
import type { FormattedRule } from '../../../../shared/types';
import type { EntityIdentityDescriptor } from '../../shared/identityDescriptor';
import { ruleIdentity } from '../ruleIdentity';
import type { RuleDraftKey } from './useRuleDrafts';

/** The trait the builder adds to a rule's summary. */
const DRAFT_TRAIT = 'Draft';

/**
 * Build the header identity descriptor for the builder rung.
 *
 * @param rule - The rule being drafted against, or `null` for a new rule.
 * @param draftKey - The draft's key, which keys the descriptor.
 * @param hasDraft - Whether a draft differs from what Okta holds (`useRuleDrafts`).
 * @returns The descriptor `PageHeader` renders.
 */
export function ruleBuilderIdentity(
  rule: FormattedRule | null,
  draftKey: RuleDraftKey,
  hasDraft: boolean,
): EntityIdentityDescriptor {
  const draft = hasDraft ? [DRAFT_TRAIT] : [];
  if (!rule) {
    return {
      key: `builder:${draftKey}`,
      name: 'New rule',
      summary: { lead: { traits: draft }, counts: [] },
    };
  }
  const base = ruleIdentity(rule);
  // The rule's own summary, with the draft marked in its lead.
  const { lead } = base.summary;
  return {
    ...base,
    key: `builder:${draftKey}`,
    summary: { ...base.summary, lead: { ...lead, traits: [...lead.traits, ...draft] } },
  };
}
