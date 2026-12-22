/**
 * @module shared/rules/ruleBaseline
 * @description The version of a rule an edit started from, and what differs in the one Okta
 * holds now. See docs/rule-builder.md.
 */
import type { FormattedRule, OktaGroupRule } from '../types';
import { excludedGroupIdsOf, excludedUserIdsOf } from '../ruleUtils';
import { diffGroupIds, ruleGroupIds, sameGroupSet } from './ruleEdit';

/** A rule's definition at one version. */
export interface RuleBaseline {
  /** The condition, byte for byte; `null` when the rule has none. */
  readonly expression: string | null;
  readonly name: string;
  readonly groupIds: readonly string[];
  /** The excluded user ids; `null` when the source did not carry them. */
  readonly excludedUserIds: readonly string[] | null;
  /** The excluded group ids; `null` when the source did not carry them. */
  readonly excludedGroupIds: readonly string[] | null;
  /** Okta's `lastUpdated`, which identifies the version. */
  readonly lastUpdated: string;
}

/** What an edit expects to find. An omitted field is not checked. */
export type RuleExpectation = Pick<RuleBaseline, 'groupIds'> & Partial<RuleBaseline>;

/**
 * How the exclusions compare. `unknown`: the version moved and one side never carried
 * them, so nobody can say they are the same.
 */
export type ExclusionDrift = 'same' | 'changed' | 'unknown';

/** How a rule differs from what an edit expected. */
export interface RuleDrift {
  /** Groups the rule targets now and did not. */
  readonly added: string[];
  /** Groups the rule targeted and does not now. */
  readonly removed: string[];
  readonly nameChanged: boolean;
  readonly expressionChanged: boolean;
  readonly exclusions: ExclusionDrift;
}

/** A raw rule as a baseline. */
export function baselineOfRaw(rule: OktaGroupRule): RuleBaseline {
  return {
    expression: rule.conditions?.expression?.value ?? null,
    name: rule.name,
    groupIds: ruleGroupIds(rule),
    excludedUserIds: excludedUserIdsOf(rule),
    excludedGroupIds: excludedGroupIdsOf(rule),
    lastUpdated: rule.lastUpdated,
  };
}

/** A listed rule as a baseline. Its condition falls back to the displayed one. */
export function baselineOfListed(rule: FormattedRule): RuleBaseline {
  return {
    expression: rule.conditionExpression || rule.condition || null,
    name: rule.name,
    groupIds: rule.groupIds,
    excludedUserIds: rule.excludedUserIds ?? null,
    excludedGroupIds: rule.excludedGroupIds ?? null,
    lastUpdated: rule.lastUpdated,
  };
}

/** Whether two reads carry the same version. A missing `lastUpdated` never matches. */
export function sameRuleVersion(a: string | undefined, b: string | undefined): boolean {
  return Boolean(a) && a === b;
}

/** Compare one exclusion list. */
function exclusionDrift(
  now: readonly string[] | null,
  expected: readonly string[] | null | undefined,
  sameVersion: boolean,
): ExclusionDrift {
  if (expected === undefined) return 'same';
  if (now === null || expected === null) return sameVersion ? 'same' : 'unknown';
  return sameGroupSet(now, expected) ? 'same' : 'changed';
}

/**
 * What changed in a rule since `expected`, or `null` when nothing an edit rests on did.
 * Contents decide, not the version: pausing and activating move `lastUpdated` too.
 *
 * @param now - The rule as Okta holds it.
 * @param expected - What the edit started from.
 */
export function ruleDrift(now: RuleBaseline, expected: RuleExpectation): RuleDrift | null {
  const sameVersion = sameRuleVersion(now.lastUpdated, expected.lastUpdated);
  const users = exclusionDrift(now.excludedUserIds, expected.excludedUserIds, sameVersion);
  const groups = exclusionDrift(now.excludedGroupIds, expected.excludedGroupIds, sameVersion);
  const drift: RuleDrift = {
    ...diffGroupIds(expected.groupIds, now.groupIds),
    nameChanged: expected.name !== undefined && now.name !== expected.name,
    expressionChanged: expected.expression !== undefined && now.expression !== expected.expression,
    exclusions:
      users === 'changed' || groups === 'changed'
        ? 'changed'
        : users === 'unknown' || groups === 'unknown'
          ? 'unknown'
          : 'same',
  };
  const moved =
    drift.added.length > 0 ||
    drift.removed.length > 0 ||
    drift.nameChanged ||
    drift.expressionChanged ||
    drift.exclusions !== 'same';
  return moved ? drift : null;
}
