/**
 * @module sidepanel/components/rules/ruleListFilters.test
 * @description The Rules list's two axes: which rules a status bucket keeps, the
 * pill words, and how a saved tab state restores — including one saved by the
 * one-chip panel the axes replaced.
 */
import { describe, it, expect } from 'vitest';
import type { FormattedRule } from '../../../shared/types';
import {
  RULE_STATUS_OPTIONS,
  conflictsUncheckedReason,
  restoreRuleFilters,
  ruleFilterCounts,
  ruleMatchesShow,
  ruleMatchesStatus,
} from './ruleListFilters';

describe('ruleMatchesStatus', () => {
  it('keeps every rule under All', () => {
    for (const status of ['ACTIVE', 'INACTIVE', 'INVALID'] as const) {
      expect(ruleMatchesStatus({ status }, 'all')).toBe(true);
    }
  });

  it('keeps exactly one Okta status per bucket', () => {
    expect(ruleMatchesStatus({ status: 'ACTIVE' }, 'active')).toBe(true);
    expect(ruleMatchesStatus({ status: 'INACTIVE' }, 'active')).toBe(false);
    expect(ruleMatchesStatus({ status: 'INACTIVE' }, 'inactive')).toBe(true);
    // A broken rule is not an inactive one: the buckets do not overlap.
    expect(ruleMatchesStatus({ status: 'INVALID' }, 'inactive')).toBe(false);
    expect(ruleMatchesStatus({ status: 'INVALID' }, 'broken')).toBe(true);
  });
});

describe('RULE_STATUS_OPTIONS', () => {
  it('labels the buckets with the row badge words', () => {
    expect(RULE_STATUS_OPTIONS.map((o) => o.label)).toEqual([
      'All',
      'Active',
      'Inactive',
      'Broken',
    ]);
  });
});

describe('restoreRuleFilters', () => {
  it('restores both saved axes', () => {
    expect(restoreRuleFilters({ statusFilter: 'broken', showFilter: 'conflicts' })).toEqual({
      statusFilter: 'broken',
      showFilter: 'conflicts',
    });
  });

  it('restores a value this version does not offer as All', () => {
    expect(restoreRuleFilters({ statusFilter: 'paused', showFilter: 'everything' })).toEqual({
      statusFilter: 'all',
      showFilter: 'all',
    });
  });

  it('maps a one-chip state onto the axis the chip belonged to', () => {
    expect(restoreRuleFilters({ activeFilter: 'active' })).toEqual({
      statusFilter: 'active',
      showFilter: 'all',
    });
    expect(restoreRuleFilters({ activeFilter: 'conflicts' })).toEqual({
      statusFilter: 'all',
      showFilter: 'conflicts',
    });
  });

  it('restores the retired current-group filter as All, on either shape', () => {
    // The list no longer offers it, so a saved one must not hide rules behind a
    // pill the reader cannot press.
    expect(restoreRuleFilters({ statusFilter: 'all', showFilter: 'current-group' })).toEqual({
      statusFilter: 'all',
      showFilter: 'all',
    });
    expect(restoreRuleFilters({ activeFilter: 'current-group' })).toEqual({
      statusFilter: 'all',
      showFilter: 'all',
    });
  });

  it('does not guess which status the old not-in-force chip meant', () => {
    // It covered Inactive and Broken together; either alone would hide rules the
    // reader asked to see.
    expect(restoreRuleFilters({ activeFilter: 'paused' })).toEqual({
      statusFilter: 'all',
      showFilter: 'all',
    });
  });

  it('prefers the two axes over a leftover one-chip field', () => {
    expect(
      restoreRuleFilters({ statusFilter: 'all', showFilter: 'all', activeFilter: 'conflicts' }),
    ).toEqual({ statusFilter: 'all', showFilter: 'all' });
  });

  it('restores nothing from an empty state', () => {
    expect(restoreRuleFilters({})).toEqual({ statusFilter: 'all', showFilter: 'all' });
  });
});

/** A rule with only the fields the axes read. */
const row = (status: FormattedRule['status'], conflicts: unknown[] = []) =>
  ({ status, conflicts }) as Pick<FormattedRule, 'status' | 'conflicts'>;

/** A rule whose conflicts were never worked out: the field is missing. */
const unchecked = (status: FormattedRule['status']) =>
  ({ status }) as Pick<FormattedRule, 'status' | 'conflicts'>;

describe('ruleMatchesShow', () => {
  it('keeps every rule under All, and only conflicting ones under Conflicts', () => {
    expect(ruleMatchesShow(row('ACTIVE'), 'all')).toBe(true);
    expect(ruleMatchesShow(row('ACTIVE'), 'conflicts')).toBe(false);
    expect(ruleMatchesShow(row('ACTIVE', [{}]), 'conflicts')).toBe(true);
  });
});

describe('ruleFilterCounts', () => {
  // Only active rules are checked for conflicts, so only active rows carry one.
  const rules = [
    row('ACTIVE'),
    row('ACTIVE', [{}]),
    row('ACTIVE', [{}]),
    row('INACTIVE'),
    row('INVALID'),
  ] as FormattedRule[];

  it('counts each pill as the rows pressing it would show', () => {
    expect(ruleFilterCounts(rules, 'all', 'all')).toEqual({
      status: { all: 5, active: 3, inactive: 1, broken: 1 },
      conflicts: 2,
    });
  });

  it('counts each axis within the other, because they combine', () => {
    // Status counts sit inside Show = Conflicts, and Conflicts inside Status = Inactive.
    expect(ruleFilterCounts(rules, 'inactive', 'conflicts')).toEqual({
      status: { all: 2, active: 2, inactive: 0, broken: 0 },
      conflicts: 0,
    });
  });

  it('withholds the conflicts count when a rule carries no conflict check', () => {
    // Absent is not zero: a rule whose conflicts were never worked out cannot be
    // counted as conflict-free.
    const counts = ruleFilterCounts(
      [row('ACTIVE'), unchecked('ACTIVE')] as FormattedRule[],
      'all',
      'all',
    );
    expect(counts.conflicts).toBeNull();
    expect(counts.status.active).toBe(2);
  });
});

describe('conflictsUncheckedReason', () => {
  it('names why Conflicts is unavailable under Inactive and Broken only', () => {
    expect(conflictsUncheckedReason('inactive')).toBe(
      'Only active rules are checked for conflicts.',
    );
    expect(conflictsUncheckedReason('broken')).toBe('Only active rules are checked for conflicts.');
    expect(conflictsUncheckedReason('all')).toBeUndefined();
    expect(conflictsUncheckedReason('active')).toBeUndefined();
  });
});
