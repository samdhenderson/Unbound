/**
 * @module shared/rules/ruleTargetFacts.test
 * @description Pins that each Okta fact picks its copy variant: both
 * sentences exist, and the flag — not the phrasing — chooses between them.
 */

import { describe, it, expect } from 'vitest';
import {
  RULE_TARGET_FACTS,
  additionConsequence,
  removalConsequence,
  retireConsequence,
} from './ruleTargetFacts';

describe('removalConsequence', () => {
  it('says members stay while removal keeps them', () => {
    expect(removalConsequence({ ...RULE_TARGET_FACTS, removalKeepsMembers: true })).toBe(
      'People this rule added stay in the group.',
    );
  });

  it('says members are removed while removal does not keep them', () => {
    expect(removalConsequence({ ...RULE_TARGET_FACTS, removalKeepsMembers: false })).toBe(
      'People this rule added are removed once the rule is active.',
    );
  });
});

describe('retireConsequence', () => {
  it('picks the keep or remove variant from deleteKeepsMembers', () => {
    expect(
      retireConsequence('Eng by title', 'Eng', { ...RULE_TARGET_FACTS, deleteKeepsMembers: true }),
    ).toBe('People Eng by title added stay in their groups; Eng now adds them.');
    expect(
      retireConsequence('Eng by title', 'Eng', { ...RULE_TARGET_FACTS, deleteKeepsMembers: false }),
    ).toBe('People Eng by title added are removed from their groups; Eng adds them again.');
  });
});

describe('additionConsequence', () => {
  it('states who is added', () => {
    expect(additionConsequence()).toBe('Everyone this rule matches is added.');
  });
});
