/**
 * @module sidepanel/components/rules/ruleImpactQuote
 * @description The quote the rule impact card prints for its read.
 * @see docs/scheduler.md
 */
import type { VerbCost } from '../../selection/verbs/types';

/**
 * What `captureRuleImpact` spends for a rule with `groupCount` target groups: one group-meta
 * request and one membership walk per group, and the org's rules listing as one group-rule walk
 * (served free when the org snapshot's walk completed).
 */
export function ruleImpactQuote(groupCount: number): VerbCost {
  return {
    requests: groupCount,
    walks: [
      { count: groupCount, kind: 'membership' },
      { count: 1, kind: 'group-rule' },
    ],
    writes: 0,
  };
}
