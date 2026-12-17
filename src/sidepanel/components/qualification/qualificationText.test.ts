/**
 * The qualifiers a rule × user check states beside the ledger's chip: read from the typed
 * verdict, and together with the chip they keep every headline distinguishable. Fixtures are
 * the real engine's verdicts over obviously fake rules and users.
 */
import { describe, expect, it } from 'vitest';
import {
  checkQualifiers,
  compactPresentation,
  groupVerdictPresentation,
  qualifierPresentation,
  type CheckQualifier,
} from './qualificationText';
import { ruleStatusBadge } from '../../../shared/ruleUtils';
import {
  doesNotMatchVerdict,
  excludedByGroupVerdict,
  excludedByUserVerdict,
  grantsVerdict,
  inactiveVerdict,
  noConditionVerdict,
  rule,
  subject,
  undeterminedVerdict,
} from './storyFixtures';
import { assessRuleForUser } from '../../../shared/membership/qualification';
import type { RuleUserVerdict } from '../../../shared/membership/qualificationTypes';

/** The words a reader sees: the chip, then each badge. */
function onScreen(verdict: RuleUserVerdict, marks: CheckQualifier[]): string {
  const chip = verdict.expression === '' ? '(no ledger)' : verdict.condition.outcome;
  return [chip, ...marks.map((mark) => qualifierPresentation(mark).label)].join(' + ');
}

const HEDGE = /\b(probably|likely|approximately|maybe|perhaps|possibly|might|may)\b|~|\?/i;

describe('checkQualifiers', () => {
  it('states nothing beside the chip when an active rule simply matches or does not', () => {
    expect(checkQualifiers(grantsVerdict)).toEqual([]);
    expect(checkQualifiers(doesNotMatchVerdict)).toEqual([]);
  });

  it('names the status of a rule that is not active, whatever the condition says', () => {
    expect(checkQualifiers(inactiveVerdict)).toEqual([{ kind: 'rule-status', status: 'INACTIVE' }]);
    const broken = assessRuleForUser(rule({ status: 'INVALID' }), subject);
    expect(checkQualifiers(broken).map((mark) => qualifierPresentation(mark).label)).toEqual([
      'Broken',
    ]);
  });

  it('names the exclusion route, by name or by group', () => {
    expect(checkQualifiers(excludedByUserVerdict)).toEqual([{ kind: 'excluded', route: 'user' }]);
    expect(checkQualifiers(excludedByGroupVerdict)).toEqual([{ kind: 'excluded', route: 'group' }]);
  });

  it('names a rule with no condition, which has no ledger to read', () => {
    expect(checkQualifiers(noConditionVerdict)).toEqual([{ kind: 'no-condition' }]);
  });

  it('leaves an unevaluable condition to the chip', () => {
    expect(checkQualifiers(undeterminedVerdict)).toEqual([]);
  });

  it('keeps every rule-page headline distinguishable on screen', () => {
    const verdicts = [
      grantsVerdict,
      inactiveVerdict,
      doesNotMatchVerdict,
      assessRuleForUser(
        rule({ status: 'INACTIVE', conditionExpression: 'user.department == "Sales"' }),
        subject,
      ),
      excludedByUserVerdict,
      excludedByGroupVerdict,
      undeterminedVerdict,
      noConditionVerdict,
    ];
    const seen = verdicts.map((verdict) => onScreen(verdict, checkQualifiers(verdict)));
    expect(new Set(seen).size).toBe(verdicts.length);
  });

  describe('a draft in the builder', () => {
    const draftOf = (statusScope: 'in' | 'out' | 'unverified') => ({
      draft: { statusScope, userStatus: 'SUSPENDED' as const },
    });

    it("never reports the rule's status", () => {
      expect(checkQualifiers(inactiveVerdict, draftOf('in'))).toEqual([]);
    });

    it('names a status scope only for a match that is not excluded', () => {
      expect(checkQualifiers(grantsVerdict, draftOf('out'))).toEqual([
        { kind: 'status-scope', scope: 'out', userStatus: 'SUSPENDED' },
      ]);
      expect(checkQualifiers(grantsVerdict, draftOf('unverified'))).toEqual([
        { kind: 'status-scope', scope: 'unverified', userStatus: 'SUSPENDED' },
      ]);
      expect(checkQualifiers(doesNotMatchVerdict, draftOf('out'))).toEqual([]);
      expect(checkQualifiers(excludedByUserVerdict, draftOf('out'))).toEqual([
        { kind: 'excluded', route: 'user' },
      ]);
    });
  });

  it('labels every qualifier with a short, unhedged mark', () => {
    const marks: CheckQualifier[] = [
      { kind: 'rule-status', status: 'INACTIVE' },
      { kind: 'rule-status', status: 'INVALID' },
      { kind: 'excluded', route: 'user' },
      { kind: 'excluded', route: 'group' },
      { kind: 'no-condition' },
      { kind: 'status-scope', scope: 'out', userStatus: 'SUSPENDED' },
      { kind: 'status-scope', scope: 'unverified', userStatus: 'SUSPENDED' },
    ];
    const labels = marks.map((mark) => qualifierPresentation(mark).label);
    expect(new Set(labels).size).toBe(labels.length);
    for (const label of labels) expect(label).not.toMatch(HEDGE);
  });
});

describe('qualifierPresentation', () => {
  it('takes a rule status’s word and treatment from the shared status map', () => {
    for (const status of ['INACTIVE', 'INVALID'] as const) {
      const { label, variant } = qualifierPresentation({ kind: 'rule-status', status });
      expect({ label, variant }).toEqual({
        label: ruleStatusBadge(status).text,
        variant: ruleStatusBadge(status).variant,
      });
    }
  });

  it('carries the reason with a badge that names an absence', () => {
    const unverified = qualifierPresentation({
      kind: 'status-scope',
      scope: 'unverified',
      userStatus: 'SUSPENDED',
    });
    expect(unverified.label).toBe('Unverified: rules reach Suspended');
    expect(unverified.reason).toBe('Which user statuses Okta rules reach has not been verified.');
    const unavailable = groupVerdictPresentation('inventory-unavailable');
    expect(unavailable.label).toBe('Rules not loaded');
    expect(unavailable.reason).toBeTruthy();
    expect(unavailable.reason).not.toMatch(HEDGE);
  });
});

describe('compactPresentation', () => {
  const labels = (verdict: RuleUserVerdict) => compactPresentation(verdict).map((m) => m.label);
  const inactiveNoMatch = assessRuleForUser(
    rule({ status: 'INACTIVE', conditionExpression: 'user.department == "Sales"' }),
    subject,
  );

  it('says what the condition does on an inactive rule, with the status beside it', () => {
    expect(labels(inactiveVerdict)).toEqual(['Matches', 'Inactive']);
    expect(labels(inactiveNoMatch)).toEqual(['Does not match', 'Inactive']);
  });

  it('names an exclusion once, by its route', () => {
    expect(labels(excludedByUserVerdict)).toEqual(['On exclusion list']);
    expect(labels(excludedByGroupVerdict)).toEqual(['In excluded group']);
  });

  it('keeps every headline distinguishable from its badges alone', () => {
    const verdicts = [
      grantsVerdict,
      inactiveVerdict,
      assessRuleForUser(rule({ status: 'INVALID' }), subject),
      doesNotMatchVerdict,
      inactiveNoMatch,
      excludedByUserVerdict,
      excludedByGroupVerdict,
      undeterminedVerdict,
      noConditionVerdict,
    ];
    const seen = verdicts.map((verdict) => labels(verdict).join(' + '));
    expect(new Set(seen).size).toBe(verdicts.length);
    for (const line of seen) expect(line).not.toMatch(HEDGE);
  });

  it('uses the ledger’s word for a verdict that cannot be reached', () => {
    expect(labels(undeterminedVerdict)).toEqual(['Cannot be determined']);
    expect(groupVerdictPresentation('undetermined').label).toBe('Cannot be determined');
  });
});
