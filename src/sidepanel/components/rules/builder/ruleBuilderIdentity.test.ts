/**
 * @module sidepanel/components/rules/builder/ruleBuilderIdentity.test
 * @description The builder header's identity descriptor: an existing rule is
 * described as the rule, a new one states only that it is new, and both are marked
 * as a draft only while one differs from what Okta holds.
 */
import { describe, it, expect } from 'vitest';
import { ruleBuilderIdentity } from './ruleBuilderIdentity';
import { ruleDraftKey } from './useRuleDrafts';
import type { FormattedRule } from '../../../../shared/types';

const rule: FormattedRule = {
  id: '0prFAKErule000000001',
  name: 'Engineering intake',
  status: 'INACTIVE',
  condition: "user.department == 'Engineering'",
  conditionExpression: "user.department == 'Engineering'",
  groupIds: ['00gFAKE0000000000001'],
  groupNames: ['Engineering'],
  userAttributes: [],
  created: '2024-01-01T00:00:00.000Z',
  lastUpdated: '2024-06-01T00:00:00.000Z',
};

describe('ruleBuilderIdentity', () => {
  it('describes an existing rule by its name, status and id, keyed apart from its detail rung', () => {
    const identity = ruleBuilderIdentity(rule, ruleDraftKey(rule.id), false);

    expect(identity.name).toBe('Engineering intake');
    expect(identity.key).toBe(`builder:rule:${rule.id}`);
    expect(identity.key).not.toBe(rule.id);
    expect(identity.summary.lead.mark).toMatchObject({ text: 'Inactive' });
    expect(identity.summary.counts).toEqual([{ value: '1', label: 'target group' }]);
    expect(identity.id).toBe(rule.id);
    expect(identity.link).toBeUndefined();
  });

  it('marks the rule as a draft only while a draft differs, and adds no notice', () => {
    const { summary } = ruleBuilderIdentity(rule, ruleDraftKey(rule.id), true);
    expect(summary.lead.traits).toContain('Draft');
    expect(summary.notice).toBeUndefined();
    const pristine = ruleBuilderIdentity(rule, ruleDraftKey(rule.id), false);
    expect(pristine.summary.lead.traits).not.toContain('Draft');
  });

  it('keeps a Broken rule’s own notice', () => {
    const broken = ruleBuilderIdentity(
      { ...rule, status: 'INVALID' },
      ruleDraftKey(rule.id),
      false,
    );
    expect(broken.summary.notice).toMatchObject({ tone: 'danger' });
  });

  it('names a new rule as new and states nothing it has no source for', () => {
    const identity = ruleBuilderIdentity(null, 'new:3', false);

    expect(identity.name).toBe('New rule');
    expect(identity.key).toBe('builder:new:3');
    expect(identity.id).toBeUndefined();
    expect(identity.summary).toEqual({ lead: { traits: [] }, counts: [] });
    expect(ruleBuilderIdentity(null, 'new:3', true).summary.lead.traits).toEqual(['Draft']);
  });
});
