/**
 * @module sidepanel/components/rules/ruleImpactFixtures
 * @description Fake impact answers for the rule page's stories: placeholder ids and
 * `example.com` people only.
 *
 * @see docs/component-explorer.md
 */
import type { ImpactPerson, RuleImpactSummary } from '../../../shared/membership/ruleImpact';
import type { RuleImpactView } from '../../hooks/useRuleImpact';

export const IMPACT_GROUP_A = '00gFAKE1a2b3c4d5e6f7';
export const IMPACT_GROUP_B = '00gFAKE9z8y7x6w5v4u3';

/** A fake member. */
export const impactMember = (n: number): ImpactPerson => ({
  id: `00uFAKE${String(n).padStart(6, '0')}`,
  name: `Person ${n}`,
  contact: `person${n}@example.com`,
});

/** 38 of 296 held alone: 31 in the first target, 7 in the second. */
export const IMPACT_SUMMARY: RuleImpactSummary = {
  ruleId: '00rFAKE0000000000001',
  ruleName: 'Engineering – Auto-assign by department',
  distinctMemberCount: 296,
  totalHeldSolely: 38,
  targetGroups: [
    {
      groupId: IMPACT_GROUP_A,
      groupName: 'Engineering – All',
      memberCount: 240,
      heldSolelyCount: 31,
      heldSolelyByRule: Array.from({ length: 31 }, (_, i) => impactMember(i + 1)),
    },
    {
      groupId: IMPACT_GROUP_B,
      groupName: 'Slack – Eng Channel',
      memberCount: 56,
      heldSolelyCount: 7,
      heldSolelyByRule: Array.from({ length: 7 }, (_, i) => impactMember(i + 40)),
    },
  ],
};

export const IMPACT_IDLE: RuleImpactView = {
  status: 'idle',
  summary: null,
  failure: null,
  progress: null,
};

export const IMPACT_RUNNING: RuleImpactView = {
  status: 'loading',
  summary: null,
  failure: null,
  progress: { current: 1, total: 2, message: 'Loading members for Engineering – All…' },
};

export const IMPACT_DONE: RuleImpactView = {
  status: 'done',
  summary: IMPACT_SUMMARY,
  failure: null,
  progress: null,
};

export const IMPACT_FAILED: RuleImpactView = {
  status: 'error',
  summary: null,
  failure: { code: 'forbidden' },
  progress: null,
};

/** No rules to compare against: the count is withheld, never 0. */
export const IMPACT_WITHHELD: RuleImpactView = {
  status: 'done',
  summary: { ...IMPACT_SUMMARY, totalHeldSolely: 0, emptyRuleInventory: true },
  failure: null,
  progress: null,
};
