/**
 * @module sidepanel/components/rules/impactCopy
 * @description The impact read's words outside its components: the withheld reason for an empty
 * rule inventory, and what the live region says for each state.
 *
 * @see docs/claims.md
 */
import { WITHHELD_WORD } from './builder/preview/previewCopy';
import type { RuleImpactView } from '../../hooks/useRuleImpact';
import { readFailureText } from '../shared/readFailureText';

/** Why the count is withheld when no rules were read to compare against. */
export const EMPTY_INVENTORY_TEXT = 'No group rules were read to compare against.';

/** What the live region says for a state: the progress, the outcome, or nothing. */
export function impactAnnouncement(view: RuleImpactView): string {
  switch (view.status) {
    case 'idle':
      return '';
    case 'loading':
      return view.progress?.message ?? 'Reading';
    case 'error':
      return `${WITHHELD_WORD.notRead}. ${readFailureText(view.failure ?? { code: 'unreported' })}`;
    case 'done':
      if (!view.summary) return '';
      return view.summary.emptyRuleInventory
        ? `${WITHHELD_WORD.stated}. ${EMPTY_INVENTORY_TEXT}`
        : `${view.summary.totalHeldSolely.toLocaleString()} held only by this rule`;
  }
}
