/**
 * What counts as a rule having moved since an edit began: contents decide, and a version that
 * moved with exclusions nobody loaded is unknown rather than unchanged.
 */
import { describe, expect, it } from 'vitest';
import { ruleDrift, type RuleBaseline } from './ruleBaseline';

const START: RuleBaseline = {
  expression: 'user.department == "Eng"',
  name: 'Engineers',
  groupIds: ['00gFAKE1', '00gFAKE2'],
  excludedUserIds: ['00uFAKE1'],
  excludedGroupIds: [],
  lastUpdated: 'v1',
};

describe('ruleDrift', () => {
  it('ignores a later version whose contents are the same, and target order', () => {
    const now = { ...START, lastUpdated: 'v2', groupIds: ['00gFAKE2', '00gFAKE1'] };
    expect(ruleDrift(now, START)).toBeNull();
  });

  it.each([
    ['one added space', { expression: 'user.department == "Eng" ' }, { expressionChanged: true }],
    ['a removed condition', { expression: null }, { expressionChanged: true }],
    ['a rename', { name: 'Eng' }, { nameChanged: true }],
    [
      'targets',
      { groupIds: ['00gFAKE1', '00gFAKE3'] },
      { added: ['00gFAKE3'], removed: ['00gFAKE2'] },
    ],
    ['an excluded user', { excludedUserIds: [] }, { exclusions: 'changed' }],
    ['an excluded group', { excludedGroupIds: ['00gFAKE9'] }, { exclusions: 'changed' }],
  ])('reports %s', (_name, change, expected) => {
    expect(ruleDrift({ ...START, ...change }, START)).toMatchObject(expected);
  });

  it('is unknown when the version moved and the exclusions were never loaded', () => {
    const start = { ...START, excludedUserIds: null };
    expect(ruleDrift(START, start)).toBeNull();
    expect(ruleDrift({ ...START, lastUpdated: 'v2' }, start)).toMatchObject({
      exclusions: 'unknown',
    });
  });

  it('never takes two reads without a version as the same version', () => {
    const unversioned = { ...START, lastUpdated: undefined as unknown as string };
    expect(ruleDrift(unversioned, { ...unversioned, excludedUserIds: null })).toMatchObject({
      exclusions: 'unknown',
    });
  });

  it('does not check a field the expectation leaves out', () => {
    expect(ruleDrift(START, { groupIds: START.groupIds })).toBeNull();
  });
});
